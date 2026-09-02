const mongoose = require("mongoose");

const NOTIFICATION_KINDS = Object.freeze([
  "task_reminder",
  "task_due",
  "task_completed",
  "missed_task",
  "check_in_reminder",
  "missed_check_in",
  "support_message",
  "daily_summary",
  "routine_pattern",
  "new_login",
  "system",
]);

const DELIVERY_STATUSES = Object.freeze([
  "queued",
  "scheduled",
  "sent",
  "delivered",
  "failed",
  "cancelled",
]);

/**
 * Every notification is persisted before any channel is attempted, so the
 * Admin "notification failures" view and the retry worker read real rows.
 *
 * `safePreview` is the ONLY text a push/email channel may render. It must never
 * contain a private reflection, a completion note, or health detail -- see
 * services/notification-content.service.js.
 *
 * `dedupeKey` + the unique index is the alert-fatigue guard: the same logical
 * event can never notify the same recipient twice.
 */
const notificationSchema = new mongoose.Schema(
  {
    recipientUserId: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
    actorUserId: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
    relationshipId: { type: mongoose.Schema.Types.ObjectId, ref: "CareRelationship" },

    kind: { type: String, enum: NOTIFICATION_KINDS, required: true },

    title: { type: String, required: true, maxlength: 120 },
    safePreview: { type: String, required: true, maxlength: 200 },

    relatedEntity: {
      type: {
        type: String,
        enum: ["task", "task_occurrence", "check_in", "device", "relationship"],
      },
      id: { type: mongoose.Schema.Types.ObjectId },
    },

    scheduledFor: { type: Date },
    readAt: { type: Date },
    openedAt: { type: Date },

    deliveries: [
      {
        _id: false,
        channel: { type: String, enum: ["in_app", "push", "email"] },
        status: { type: String, enum: DELIVERY_STATUSES },
        attemptCount: { type: Number, default: 0 },
        providerMessageId: String,
        failureCode: String,
        lastAttemptAt: Date,
      },
    ],

    dedupeKey: { type: String, required: true },
    expiresAt: { type: Date },
  },
  { timestamps: true, strict: "throw", optimisticConcurrency: true }
);

notificationSchema.index({ recipientUserId: 1, createdAt: -1 });
notificationSchema.index({ recipientUserId: 1, readAt: 1, createdAt: -1 });
notificationSchema.index({ "deliveries.status": 1, scheduledFor: 1 });
notificationSchema.index({ recipientUserId: 1, dedupeKey: 1 }, { unique: true });
notificationSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

module.exports =
  mongoose.models.Notification ||
  mongoose.model("Notification", notificationSchema, "notifications");
module.exports.notificationSchema = notificationSchema;
module.exports.NOTIFICATION_KINDS = NOTIFICATION_KINDS;
module.exports.DELIVERY_STATUSES = DELIVERY_STATUSES;
