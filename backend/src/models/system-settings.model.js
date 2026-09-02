const mongoose = require("mongoose");

/**
 * Single-document (key: "global") settings the Admin module edits: default
 * alert thresholds, upload limits, retention windows, notification templates.
 */
const systemSettingsSchema = new mongoose.Schema(
  {
    key: {
      type: String,
      enum: ["global"],
      required: true,
      default: "global",
      immutable: true,
    },

    defaultMissedTaskAlertMinutes: { type: Number, default: 30 },
    defaultMissedCheckInMinutes: { type: Number, default: 60 },
    defaultCheckInTimeMinute: { type: Number, default: 480 }, // 8:00 AM

    maximumImageBytes: { type: Number, default: 5 * 1024 * 1024 },
    maximumVoiceSeconds: { type: Number, default: 30 },
    otpExpiryMinutes: { type: Number, default: 5 },

    notificationRetentionDays: { type: Number, default: 90 },
    auditRetentionDays: { type: Number, default: 365 },
    reportExportRetentionDays: { type: Number, default: 30 },
    deletedAccountRetentionDays: { type: Number, default: 30 },

    maintenanceMode: { type: Boolean, default: false },

    notificationTemplates: {
      taskReminder: { type: String, default: "Reminder: {{taskTitle}} is coming up." },
      missedTask: { type: String, default: "{{name}} missed a task: {{taskTitle}}." },
      missedCheckIn: { type: String, default: "{{name}} hasn't checked in today." },
      dailySummary: { type: String, default: "Here's today's summary for {{name}}." },
    },

    version: { type: Number, default: 1 },
    updatedByAdminId: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
  },
  { timestamps: true, strict: "throw", optimisticConcurrency: true }
);

systemSettingsSchema.index({ key: 1 }, { unique: true });

module.exports =
  mongoose.models.SystemSettings ||
  mongoose.model("SystemSettings", systemSettingsSchema, "systemSettings");
module.exports.systemSettingsSchema = systemSettingsSchema;
