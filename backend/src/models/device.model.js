const mongoose = require("mongoose");

/**
 * A registered installation. Holds the Expo push token AND the per-device
 * accessibility settings, so a Secondary user's large-text / high-contrast
 * choice survives reinstall and is readable by the caregiver's device list.
 */
const deviceSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },
    installationId: { type: String, required: true },
    platform: { type: String, enum: ["android", "ios"], required: true },
    deviceName: { type: String, maxlength: 80 },
    manufacturer: { type: String, maxlength: 80 },
    modelName: { type: String, maxlength: 80 },
    osName: { type: String, maxlength: 40 },
    osVersion: { type: String, maxlength: 40 },
    timezone: { type: String, maxlength: 80 },
    appVersion: { type: String, maxlength: 20 },
    expoPushToken: { type: String },

    status: { type: String, enum: ["active", "revoked"], default: "active" },
    trustedAt: { type: Date },
    revokedAt: { type: Date },
    revokedByUserId: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
    lastSeenAt: { type: Date, default: Date.now },
    lastSyncedAt: { type: Date },

    accessibility: {
      largeText: { type: Boolean, default: false },
      largeButtons: { type: Boolean, default: false },
      highContrast: { type: Boolean, default: false },
      simpleNavigation: { type: Boolean, default: false },
      reminderVibration: { type: Boolean, default: true },
      voiceReminders: { type: Boolean, default: false },
      reminderVolume: {
        type: String,
        enum: ["muted", "low", "medium", "loud"],
        default: "medium",
      },
    },

    security: {
      appLockEnabled: { type: Boolean, default: false },
    },
  },
  { timestamps: true, strict: "throw", optimisticConcurrency: true },
);

deviceSchema.index({ installationId: 1 }, { unique: true });
deviceSchema.index(
  { expoPushToken: 1 },
  {
    unique: true,
    partialFilterExpression: { expoPushToken: { $type: "string" } },
  },
);
deviceSchema.index({ userId: 1, status: 1, lastSeenAt: -1 });

module.exports =
  mongoose.models.Device || mongoose.model("Device", deviceSchema, "devices");
module.exports.deviceSchema = deviceSchema;
