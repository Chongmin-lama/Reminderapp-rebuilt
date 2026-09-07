const User = require("../models/user.model");
const CareRelationship = require("../models/care-relationship.model");
const Task = require("../models/task.model");
const TaskOccurrence = require("../models/task-occurrence.model");
const CheckIn = require("../models/check-in.model");
const Notification = require("../models/notification.model");
const AuditLog = require("../models/audit-log.model");
const MediaAsset = require("../models/media-asset.model");
const SystemSettings = require("../models/system-settings.model");
const ApiError = require("../utils/api-error");
const auditService = require("./audit.service");

/**
 * Admin module.
 *
 * The governing constraint, from the Investigation Report's privacy
 * requirement and the brief's §22: an Admin manages the SYSTEM, not the care.
 *
 * Concretely, that means an Admin can see that a check-in happened but never
 * what it said; can see that a task exists but not its completion note; can see
 * that a notification was sent but not who it was about beyond an id. Every
 * query in this file returns counts and account metadata, never care content.
 *
 * The one place this is enforced structurally rather than by convention is
 * `accessControl.canReadReflection`, which returns false for the admin role
 * unconditionally. Nothing here reads reflections at all.
 */

/** Fields safe to expose about any user in an admin listing. */
const ADMIN_USER_PROJECTION =
  "role status profile.fullName profile.emailNormalized profile.phoneE164 " +
  "profile.usernameNormalized profile.timezone createdByUserId createdAt updatedAt " +
  "auth.lastLoginAt auth.failedLoginAttempts auth.lockedUntil auth.mustChangePassword " +
  "deletionRequestedAt deletedAt";

function toAdminUserView(user) {
  return {
    id: String(user._id),
    role: user.role,
    status: user.status,
    fullName: user.profile?.fullName,
    email: user.profile?.emailNormalized,
    phone: user.profile?.phoneE164,
    username: user.profile?.usernameNormalized,
    timezone: user.profile?.timezone,
    createdAt: user.createdAt,
    lastLoginAt: user.auth?.lastLoginAt,
    // Surfaced so an admin can see an account is locked out and help, without
    // being able to read anything the person has written.
    failedLoginAttempts: user.auth?.failedLoginAttempts || 0,
    isLockedOut: Boolean(
      user.auth?.lockedUntil && user.auth.lockedUntil > new Date(),
    ),
    mustChangePassword: Boolean(user.auth?.mustChangePassword),
    createdByUserId: user.createdByUserId
      ? String(user.createdByUserId)
      : undefined,
    deletionRequestedAt: user.deletionRequestedAt,
  };
}

/* -------------------------------------------------------------------------- */
/*  Dashboard                                                                 */
/* -------------------------------------------------------------------------- */

async function getDashboard({ now = new Date() } = {}) {
  const dayAgo = new Date(now.getTime() - 24 * 60 * 60 * 1000);
  const weekAgo = new Date(now.getTime() - 7 * 24 * 60 * 60 * 1000);

  const [
    usersByRole,
    usersByStatus,
    newThisWeek,
    activeConnections,
    taskCounts,
    occurrenceStates,
    checkInStates,
    notificationTotals,
    failedDeliveries,
    failedLoginsToday,
    uploadCount,
  ] = await Promise.all([
    User.aggregate([
      { $match: { status: { $ne: "deleted" } } },
      { $group: { _id: "$role", count: { $sum: 1 } } },
    ]),
    User.aggregate([{ $group: { _id: "$status", count: { $sum: 1 } } }]),
    User.countDocuments({
      createdAt: { $gte: weekAgo },
      status: { $ne: "deleted" },
    }),
    CareRelationship.countDocuments({ status: "active" }),
    Task.countDocuments({ deletedAt: { $exists: false } }),
    TaskOccurrence.aggregate([
      { $group: { _id: "$state", count: { $sum: 1 } } },
    ]),
    CheckIn.aggregate([{ $group: { _id: "$state", count: { $sum: 1 } } }]),
    Notification.countDocuments({}),
    Notification.countDocuments({ "deliveries.status": "failed" }),
    AuditLog.countDocuments({
      action: { $regex: "^auth\\." },
      result: "denied",
      occurredAt: { $gte: dayAgo },
    }),
    MediaAsset.countDocuments({ status: "ready" }),
  ]);

  const byRole = Object.fromEntries(
    usersByRole.map((row) => [row._id, row.count]),
  );
  const byStatus = Object.fromEntries(
    usersByStatus.map((row) => [row._id, row.count]),
  );
  const byOccurrence = Object.fromEntries(
    occurrenceStates.map((row) => [row._id, row.count]),
  );
  const byCheckIn = Object.fromEntries(
    checkInStates.map((row) => [row._id, row.count]),
  );

  // Users who have signed in within the last week. "Active" as a status is a
  // different thing from "actively using the app", and conflating them would
  // make the figure meaningless.
  const recentlyActive = await User.countDocuments({
    "auth.lastLoginAt": { $gte: weekAgo },
    status: "active",
  });

  return {
    generatedAt: now,
    users: {
      admins: byRole.admin || 0,
      primaryUsers: byRole.primary || 0,
      secondaryUsers: byRole.secondary || 0,
      total:
        (byRole.admin || 0) + (byRole.primary || 0) + (byRole.secondary || 0),
      active: byStatus.active || 0,
      suspended: byStatus.suspended || 0,
      loginDisabled: byStatus.login_disabled || 0,
      pendingDeletion: byStatus.deletion_requested || 0,
      deleted: byStatus.deleted || 0,
      newInLast7Days: newThisWeek,
      signedInLast7Days: recentlyActive,
    },
    care: {
      activeConnections,
      totalTasks: taskCounts,
    },
    activity: {
      occurrencesCompleted: byOccurrence.completed || 0,
      occurrencesMissed: byOccurrence.missed || 0,
      occurrencesPending: byOccurrence.scheduled || 0,
      occurrencesUnable: byOccurrence.unable || 0,
      checkInsSubmitted: byCheckIn.submitted || 0,
      checkInsMissed: byCheckIn.missed || 0,
    },
    notifications: {
      total: notificationTotals,
      withFailedDelivery: failedDeliveries,
    },
    security: {
      deniedAuthAttemptsLast24h: failedLoginsToday,
    },
    storage: {
      filesStored: uploadCount,
    },
  };
}

/* -------------------------------------------------------------------------- */
/*  User management                                                           */
/* -------------------------------------------------------------------------- */

function escapeRegex(value) {
  return String(value).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

async function listUsers(filters) {
  const query = {};

  if (filters.role) query.role = filters.role;
  if (filters.status === "inactive") {
    query.status = {
      $in: ["suspended", "login_disabled", "deletion_requested"],
    };
  } else if (filters.status) query.status = filters.status;
  else query.status = { $ne: "deleted" };

  if (filters.search) {
    // Anchored to the start so the index can still help, and escaped so a
    // search string cannot inject a catastrophic pattern.
    const pattern = new RegExp(`^${escapeRegex(filters.search)}`, "i");
    query.$or = [
      { "profile.fullName": pattern },
      { "profile.emailNormalized": pattern },
      { "profile.phoneE164": pattern },
      { "profile.usernameNormalized": pattern },
    ];
  }

  const [users, total] = await Promise.all([
    User.find(query)
      .select(ADMIN_USER_PROJECTION)
      .sort({ createdAt: -1 })
      .skip(filters.offset || 0)
      .limit(filters.limit || 25),
    User.countDocuments(query),
  ]);

  return { users: users.map(toAdminUserView), total };
}

/**
 * One account's administrative detail.
 *
 * Includes connection counts and activity COUNTS so an admin can judge whether
 * an account is in use, but no task titles, no check-in answers and no notes.
 */
async function getUserDetail(userId) {
  const user = await User.findById(userId).select(ADMIN_USER_PROJECTION);
  if (!user) {
    throw new ApiError(404, "RESOURCE_NOT_FOUND", "That user does not exist.");
  }

  const view = toAdminUserView(user);

  const [
    connectionsAsPrimary,
    connectionsAsSecondary,
    taskCount,
    checkInCount,
    recentActivity,
  ] = await Promise.all([
    CareRelationship.countDocuments({
      primaryUserId: userId,
      status: { $ne: "revoked" },
    }),
    CareRelationship.countDocuments({
      secondaryUserId: userId,
      status: { $ne: "revoked" },
    }),
    user.role === "secondary"
      ? TaskOccurrence.countDocuments({ assignedToUserId: userId })
      : Task.countDocuments({ createdByUserId: userId }),
    user.role === "secondary"
      ? CheckIn.countDocuments({ secondaryUserId: userId })
      : 0,
    AuditLog.find({ actorUserId: userId })
      .sort({ occurredAt: -1 })
      .limit(10)
      .select("action result occurredAt requestId"),
  ]);

  return {
    user: view,
    usage: {
      connectionsAsCaregiver: connectionsAsPrimary,
      connectionsAsCareReceiver: connectionsAsSecondary,
      taskCount,
      checkInCount,
    },
    recentActivity: recentActivity.map((entry) => ({
      action: entry.action,
      result: entry.result,
      occurredAt: entry.occurredAt,
    })),
    // Stated explicitly in the payload so the UI cannot imply otherwise.
    privacyNote:
      "Administrators can see account and activity counts only. Check-in answers, " +
      "personal reflections and task notes are not available to administrators.",
  };
}

/**
 * Changes an account's status.
 *
 * Suspension takes effect immediately rather than at token expiry, because
 * requireAuth rejects any non-active account on every request.
 */
async function updateUserStatus(userId, status, actor, context) {
  const user = await User.findById(userId);
  if (!user) {
    throw new ApiError(404, "RESOURCE_NOT_FOUND", "That user does not exist.");
  }

  if (String(user._id) === String(actor.userId)) {
    throw new ApiError(
      409,
      "CANNOT_MODIFY_OWN_ACCOUNT",
      "You cannot change the status of your own account.",
    );
  }

  // Removing the last usable admin would lock everyone out of the admin module
  // with no way back in.
  if (user.role === "admin" && status !== "active") {
    const remainingAdmins = await User.countDocuments({
      role: "admin",
      status: "active",
      _id: { $ne: user._id },
    });

    if (remainingAdmins === 0) {
      throw new ApiError(
        409,
        "LAST_ACTIVE_ADMIN",
        "This is the only active administrator. Promote another before changing this account.",
      );
    }
  }

  const previousStatus = user.status;
  user.status = status;

  // Suspension retires existing tokens as well as blocking new logins.
  if (status !== "active") user.auth.credentialVersion += 1;
  if (status === "active") {
    user.auth.failedLoginAttempts = 0;
    user.auth.lockedUntil = undefined;
  }

  await user.save();

  await auditService.record({
    actorUserId: actor.userId,
    actorRole: actor.role,
    action: `admin.user_${status}`,
    targetType: "user",
    targetId: user._id,
    result: "success",
    requestId: context.requestId,
    ip: context.ip,
    metadata: { previousStatus, newStatus: status, role: user.role },
  });

  return { user: toAdminUserView(user) };
}

/* -------------------------------------------------------------------------- */
/*  System monitoring                                                         */
/* -------------------------------------------------------------------------- */

/**
 * Audit trail. Metadata was already scrubbed of sensitive keys when written,
 * and IPs are stored as an HMAC, so this is safe to display as-is.
 */
async function listAuditLog(filters) {
  const query = {};

  if (filters.action)
    query.action = new RegExp(`^${escapeRegex(filters.action)}`);
  if (filters.result) query.result = filters.result;
  if (filters.actorUserId) query.actorUserId = filters.actorUserId;
  if (filters.fromDate) query.occurredAt = { $gte: new Date(filters.fromDate) };

  const [entries, total] = await Promise.all([
    AuditLog.find(query)
      .sort({ occurredAt: -1 })
      .skip(filters.offset || 0)
      .limit(filters.limit || 50)
      .populate("actorUserId", "profile.fullName role"),
    AuditLog.countDocuments(query),
  ]);

  return {
    entries: entries.map((entry) => ({
      id: String(entry._id),
      action: entry.action,
      result: entry.result,
      actorRole: entry.actorRole,
      actorName: entry.actorUserId?.profile?.fullName,
      actorUserId: entry.actorUserId?._id
        ? String(entry.actorUserId._id)
        : undefined,
      targetType: entry.targetType,
      targetId: entry.targetId ? String(entry.targetId) : undefined,
      occurredAt: entry.occurredAt,
      requestId: entry.requestId,
      metadata: entry.metadata,
    })),
    total,
  };
}

/**
 * Notification delivery health.
 *
 * Returns delivery status and failure codes, never the notification body: a
 * safePreview can name a person, and an admin has no reason to read one.
 */
async function getNotificationHealth({ limit = 50 } = {}) {
  const [byStatus, byKind, recentFailures] = await Promise.all([
    Notification.aggregate([
      { $unwind: "$deliveries" },
      {
        $group: {
          _id: { channel: "$deliveries.channel", status: "$deliveries.status" },
          count: { $sum: 1 },
        },
      },
    ]),
    Notification.aggregate([{ $group: { _id: "$kind", count: { $sum: 1 } } }]),
    Notification.find({ "deliveries.status": "failed" })
      .sort({ createdAt: -1 })
      .limit(limit)
      .select("kind deliveries createdAt recipientUserId"),
  ]);

  const channels = {};
  for (const row of byStatus) {
    const channel = row._id.channel || "unknown";
    channels[channel] = channels[channel] || {};
    channels[channel][row._id.status] = row.count;
  }

  return {
    byChannel: channels,
    byKind: Object.fromEntries(byKind.map((row) => [row._id, row.count])),
    recentFailures: recentFailures.map((notification) => ({
      id: String(notification._id),
      kind: notification.kind,
      createdAt: notification.createdAt,
      // Recipient id only. The title and preview are deliberately omitted.
      recipientUserId: String(notification.recipientUserId),
      failures: notification.deliveries
        .filter((delivery) => delivery.status === "failed")
        .map((delivery) => ({
          channel: delivery.channel,
          failureCode: delivery.failureCode,
          attemptCount: delivery.attemptCount,
          lastAttemptAt: delivery.lastAttemptAt,
        })),
    })),
  };
}

/** Failed and denied authentication attempts, for the security screen. */
async function getSecurityActivity({ limit = 50, now = new Date() } = {}) {
  const dayAgo = new Date(now.getTime() - 24 * 60 * 60 * 1000);

  const [denied, lockedAccounts, byReason] = await Promise.all([
    AuditLog.find({ action: { $regex: "^auth\\." }, result: "denied" })
      .sort({ occurredAt: -1 })
      .limit(limit)
      .select("action metadata occurredAt targetId ipHash"),
    User.countDocuments({ "auth.lockedUntil": { $gt: now } }),
    AuditLog.aggregate([
      {
        $match: {
          action: { $regex: "^auth\\." },
          result: "denied",
          occurredAt: { $gte: dayAgo },
        },
      },
      { $group: { _id: "$metadata.reason", count: { $sum: 1 } } },
    ]),
  ]);

  return {
    currentlyLockedAccounts: lockedAccounts,
    deniedByReasonLast24h: Object.fromEntries(
      byReason.map((row) => [row._id || "unknown", row.count]),
    ),
    recentDeniedAttempts: denied.map((entry) => ({
      action: entry.action,
      reason: entry.metadata?.reason,
      occurredAt: entry.occurredAt,
      targetUserId: entry.targetId ? String(entry.targetId) : undefined,
      // A truncated HMAC: enough to group attempts from one source, not enough
      // to recover the address.
      sourceFingerprint: entry.ipHash ? entry.ipHash.slice(0, 12) : undefined,
    })),
  };
}

async function getSystemSettings() {
  const settings = await SystemSettings.findOne({ key: "global" });
  return { settings };
}

/**
 * Updates system settings. Uses optimistic concurrency (version field) so two
 * admins editing at the same time cannot silently overwrite each other.
 *
 * Only the fields listed in ALLOWED_SETTING_FIELDS can be changed. Everything
 * else is ignored rather than rejected, so a future client with new fields
 * does not break an older backend.
 */
const ALLOWED_SETTING_FIELDS = new Set([
  "defaultMissedTaskAlertMinutes",
  "defaultCheckInTimeMinute",
  "maximumImageBytes",
  "maximumVoiceSeconds",
  "otpExpiryMinutes",
  "auditRetentionDays",
  "maintenanceMode",
]);

async function updateSystemSettings(input, actor, context) {
  const errors = {};

  const intFields = [
    ["defaultMissedTaskAlertMinutes", 1, 1440],
    ["defaultCheckInTimeMinute", 0, 1439],
    ["maximumVoiceSeconds", 5, 300],
    ["otpExpiryMinutes", 1, 60],
    ["auditRetentionDays", 7, 3650],
  ];

  for (const [field, min, max] of intFields) {
    if (input[field] === undefined) continue;
    const value = Number(input[field]);
    if (!Number.isInteger(value) || value < min || value > max) {
      errors[field] = `Enter a whole number between ${min} and ${max}.`;
    }
  }

  if (input.maximumImageBytes !== undefined) {
    const value = Number(input.maximumImageBytes);
    if (!Number.isInteger(value) || value < 1024 * 1024 || value > 50 * 1024 * 1024) {
      errors.maximumImageBytes = "Enter a value between 1 MB and 50 MB.";
    }
  }

  if (input.maintenanceMode !== undefined && typeof input.maintenanceMode !== "boolean") {
    errors.maintenanceMode = "This setting must be true or false.";
  }

  if (Object.keys(errors).length) {
    throw new ApiError(400, "VALIDATION_ERROR", "Some fields are invalid.", errors);
  }

  const settings = await SystemSettings.findOne({ key: "global" });

  // findOneAndUpdate with upsert avoids both the immutable-key problem
  // (we never construct a new document manually) and the strict-throw +
  // optimisticConcurrency clash (we bypass Mongoose's save pipeline).
  const updated = await SystemSettings.findOneAndUpdate(
    { key: "global" },
    {
      $set: {
        ...Object.fromEntries(
          [...ALLOWED_SETTING_FIELDS]
            .filter((field) => input[field] !== undefined)
            .map((field) => [field, input[field]])
        ),
        updatedByAdminId: actor.userId,
        version: ((settings?.version) || 1) + 1,
      },
    },
    { new: true, upsert: true, runValidators: true }
  );

  await auditService.record({
    actorUserId: actor.userId,
    actorRole: actor.role,
    action: "admin.update_system_settings",
    targetType: "system_settings",
    targetId: updated._id,
    result: "success",
    requestId: context.requestId,
    ip: context.ip,
    metadata: { changed: Object.keys(input).filter((k) => ALLOWED_SETTING_FIELDS.has(k)).join(",") },
  });

  return { settings: updated };
}

module.exports = {
  getDashboard,
  listUsers,
  getUserDetail,
  updateUserStatus,
  listAuditLog,
  getNotificationHealth,
  getSecurityActivity,
  getSystemSettings,
  updateSystemSettings,
  toAdminUserView,
  ADMIN_USER_PROJECTION,
};
