const Notification = require("../models/notification.model");
const User = require("../models/user.model");
const Device = require("../models/device.model");
const content = require("./notification-content.service");

/**
 * Notification engine.
 *
 * Every notification is PERSISTED FIRST and delivered second, so the Admin
 * "notification failures" view and the retry worker read real rows rather than
 * guesses. Delivery attempts are recorded per channel with a status and an
 * attempt count.
 *
 * Alert-fatigue controls, which the Investigation Report calls out explicitly
 * (Baric et al. 2019; UC Davis PSNet):
 *   - dedupeKey + unique index: one logical event notifies a person once
 *   - per-user preference switches per notification kind
 *   - quiet hours defer rather than drop
 *   - not every event goes through every channel
 */

const MAX_DELIVERY_ATTEMPTS = 3;

/** Maps a notification kind to the preference switch that governs it. */
const PREFERENCE_FOR_KIND = Object.freeze({
  task_reminder: "incompleteTasks",
  missed_task: "missedImportantTasks",
  check_in_reminder: "incompleteTasks",
  task_due: "incompleteTasks",
  missed_check_in: "missedCheckIns",
  routine_pattern: "patternAlerts",
  new_login: "newLoginAlerts",
  daily_summary: "dailySummary",
});

function isWithinQuietHours(preferences, minuteOfDay) {
  const quiet = preferences?.quietHours;
  if (!quiet?.enabled) return false;
  if (quiet.startMinute === undefined || quiet.endMinute === undefined)
    return false;

  // A window that wraps past midnight (e.g. 22:00 -> 07:00) is two ranges.
  if (quiet.startMinute <= quiet.endMinute) {
    return minuteOfDay >= quiet.startMinute && minuteOfDay < quiet.endMinute;
  }
  return minuteOfDay >= quiet.startMinute || minuteOfDay < quiet.endMinute;
}

/**
 * Decides whether this recipient wants this notification, and on which
 * channels. Returns null when the notification should not be created at all.
 */
function resolveDelivery(recipient, kind, { now = new Date() } = {}) {
  const preferences = recipient.notificationPreferences || {};

  const preferenceKey = PREFERENCE_FOR_KIND[kind];
  if (preferenceKey) {
    const setting = preferences[preferenceKey];
    // dailySummary is an object with its own enabled flag.
    const enabled =
      typeof setting === "object" && setting !== null
        ? setting.enabled
        : setting;
    if (enabled === false) return null;
  }

  // The in-app record is always written: the notification list must stay
  // complete even when push is off, otherwise history silently loses events.
  const channels = ["in_app"];

  const channelPreference =
    preferences.channel || (recipient.role === "primary" ? "both" : "push");
  const timezone = recipient.profile?.timezone || "UTC";
  const quiet = isWithinQuietHours(
    preferences,
    content.minuteOfDayInZone(now, timezone),
  );

  if (!quiet) {
    if (channelPreference === "push" || channelPreference === "both")
      channels.push("push");
    if (channelPreference === "email" || channelPreference === "both")
      channels.push("email");
  }

  return { channels, deferredForQuietHours: quiet };
}

/**
 * Creates a notification, or returns the existing one when the same logical
 * event has already notified this recipient.
 *
 * `dedupeKey` should describe the EVENT, not the moment -- for example
 * `missed_check_in:<checkInId>` -- so a monitoring job that runs every five
 * minutes cannot produce five alerts.
 */
async function createNotification({
  recipientUserId,
  actorUserId,
  relationshipId,
  kind,
  dedupeKey,
  relatedEntity,
  build,
  scheduledFor,
  expiresAt,
  now = new Date(),
}) {
  const recipient = await User.findById(recipientUserId).select(
    "role status profile.fullName profile.timezone notificationPreferences",
  );

  if (!recipient || recipient.status !== "active") return null;

  const delivery = resolveDelivery(recipient, kind, { now });
  if (!delivery) return { suppressed: true, reason: "preference_disabled" };

  const preferences = recipient.notificationPreferences || {};
  const message = content.assertPreviewIsSafe(
    build({
      hidePreviews: preferences.hidePrivateNotificationPreviews === true,
      timezone: recipient.profile?.timezone || "UTC",
    }),
    build.source || {},
  );

  const deliveries = delivery.channels.map((channel) => ({
    channel,
    status: channel === "in_app" ? "delivered" : "queued",
    attemptCount: 0,
    lastAttemptAt: channel === "in_app" ? now : undefined,
  }));

  try {
    const notification = await Notification.create({
      recipientUserId,
      actorUserId,
      relationshipId,
      kind,
      title: message.title,
      safePreview: message.safePreview,
      relatedEntity,
      scheduledFor: scheduledFor || now,
      deliveries,
      dedupeKey,
      expiresAt,
    });

    return {
      notification,
      created: true,
      deferred: delivery.deferredForQuietHours,
    };
  } catch (error) {
    // The unique (recipientUserId, dedupeKey) index is the duplicate guard.
    if (error?.code === 11000) {
      const existing = await Notification.findOne({
        recipientUserId,
        dedupeKey,
      });
      return { notification: existing, created: false, duplicate: true };
    }
    throw error;
  }
}

/**
 * Attempts outbound delivery for queued channels.
 *
 * The push transport is isolated behind `sendPush` so Expo can be swapped for
 * another provider, or stubbed in tests, without touching this logic.
 */
async function processQueuedDeliveries({
  limit = 50,
  now = new Date(),
  transports = {},
} = {}) {
  const pending = await Notification.find({
    "deliveries.status": { $in: ["queued", "failed"] },
    $or: [
      { scheduledFor: { $lte: now } },
      { scheduledFor: { $exists: false } },
    ],
  })
    .sort({ createdAt: 1 })
    .limit(limit);

  let sent = 0;
  let failed = 0;
  let abandoned = 0;

  for (const notification of pending) {
    const recipient = await User.findById(notification.recipientUserId).select(
      "profile.emailNormalized",
    );
    const devices = await Device.find({
      userId: notification.recipientUserId,
      status: "active",
      expoPushToken: { $exists: true },
    }).select("expoPushToken");

    let changed = false;

    for (const delivery of notification.deliveries) {
      if (!["queued", "failed"].includes(delivery.status)) continue;

      if (delivery.attemptCount >= MAX_DELIVERY_ATTEMPTS) {
        delivery.status = "failed";
        delivery.failureCode = "max_attempts_exceeded";
        abandoned += 1;
        changed = true;
        continue;
      }

      const transport = transports[delivery.channel];
      delivery.attemptCount += 1;
      delivery.lastAttemptAt = now;
      changed = true;

      if (!transport) {
        // No transport configured for this channel in this environment. Record
        // it honestly rather than pretending the message was delivered.
        delivery.status = "failed";
        delivery.failureCode = "transport_not_configured";
        failed += 1;
        continue;
      }

      try {
        const result = await transport({
          notification,
          email: recipient?.profile?.emailNormalized,
          tokens: devices.map((device) => device.expoPushToken),
        });
        delivery.status = "sent";
        delivery.providerMessageId = result?.messageId;
        delivery.failureCode = undefined;
        sent += 1;
      } catch (error) {
        delivery.status = "failed";
        delivery.failureCode = String(
          error?.code || error?.message || "send_failed",
        ).slice(0, 80);
        failed += 1;
      }
    }

    if (changed) await notification.save();
  }

  return { processed: pending.length, sent, failed, abandoned };
}

async function listForRecipient(
  recipientUserId,
  { limit = 30, offset = 0, unreadOnly = false },
) {
  const query = { recipientUserId };
  if (unreadOnly) query.readAt = { $exists: false };

  const [notifications, total, unreadCount] = await Promise.all([
    Notification.find(query).sort({ createdAt: -1 }).skip(offset).limit(limit),
    Notification.countDocuments(query),
    Notification.countDocuments({
      recipientUserId,
      readAt: { $exists: false },
    }),
  ]);

  return {
    notifications: notifications.map(toNotificationView),
    total,
    unreadCount,
  };
}

function toNotificationView(notification) {
  return {
    id: String(notification._id),
    kind: notification.kind,
    title: notification.title,
    preview: notification.safePreview,
    relatedEntity: notification.relatedEntity?.id
      ? {
          type: notification.relatedEntity.type,
          id: String(notification.relatedEntity.id),
        }
      : undefined,
    readAt: notification.readAt,
    createdAt: notification.createdAt,
    // Delivery status is surfaced so the Admin monitoring screen has real data.
    deliveryStatus: notification.deliveries.map((delivery) => ({
      channel: delivery.channel,
      status: delivery.status,
      attemptCount: delivery.attemptCount,
      failureCode: delivery.failureCode,
    })),
  };
}

async function markRead(notificationId, recipientUserId) {
  return Notification.findOneAndUpdate(
    { _id: notificationId, recipientUserId, readAt: { $exists: false } },
    { $set: { readAt: new Date() } },
    { new: true },
  );
}

async function markAllRead(recipientUserId) {
  const result = await Notification.updateMany(
    { recipientUserId, readAt: { $exists: false } },
    { $set: { readAt: new Date() } },
  );
  return { updated: result.modifiedCount };
}

async function getUnreadCount(recipientUserId) {
  return Notification.countDocuments({
    recipientUserId,
    readAt: { $exists: false },
  });
}

async function clearAll(recipientUserId) {
  const result = await Notification.deleteMany({ recipientUserId });
  return { deleted: result.deletedCount || 0 };
}

/**
 * Sends a short supportive message from a caregiver to their care receiver.
 *
 * The message appears in the Secondary user's notification inbox. It is
 * intentionally limited to 120 characters so a lock-screen preview shows the
 * full text without truncation.
 */
async function sendSupportMessage(caregiverUserId, secondaryUserId, message) {
  const CareRelationship = require("../models/care-relationship.model");
  const ApiError = require("../utils/api-error");

  if (!secondaryUserId) {
    // Find the most recently active connection for this caregiver.
    const relationship = await CareRelationship.findOne({
      primaryUserId: caregiverUserId,
      status: "active",
    }).sort({ createdAt: -1 });

    if (!relationship) {
      throw new ApiError(
        404,
        "NO_CONNECTION",
        "No active care connection found.",
      );
    }

    return sendSupportMessage(caregiverUserId, String(relationship.secondaryUserId), message);
  }

  const relationship = await CareRelationship.findOne({
    primaryUserId: caregiverUserId,
    secondaryUserId,
    status: "active",
  });

  if (!relationship) {
    throw new ApiError(
      404,
      "CONNECTION_NOT_FOUND",
      "This care connection does not exist or is not active.",
    );
  }

  const now = new Date();
  const dedupeKey = `support_message:${caregiverUserId}:${secondaryUserId}:${Math.floor(now.getTime() / 60000)}`;

  const caregiver = await User.findById(caregiverUserId).select("profile.fullName");
  const senderName = caregiver?.profile?.fullName?.split(" ")[0] ?? "Your caregiver";

  const result = await createNotification({
    recipientUserId: secondaryUserId,
    actorUserId: caregiverUserId,
    relationshipId: relationship._id,
    kind: "support_message",
    dedupeKey,
    build: () => ({
      title: `A message from ${senderName}`,
      safePreview: message,
    }),
    now,
  });

  return { sent: true, duplicate: result?.duplicate ?? false };
}

module.exports = {
  createNotification,
  processQueuedDeliveries,
  listForRecipient,
  markRead,
  markAllRead,
  getUnreadCount,
  clearAll,
  sendSupportMessage,
  resolveDelivery,
  isWithinQuietHours,
  toNotificationView,
  MAX_DELIVERY_ATTEMPTS,
};
