const mongoose = require("mongoose");

/**
 * Subdocument schemas shared by several collections.
 *
 * `permissions` is the privacy backbone of the platform: a Secondary user's
 * data is only visible to a Primary user through an active CareRelationship,
 * and only for the flags enabled here. See services/access-control.service.js.
 */
const permissionsSchema = new mongoose.Schema(
  {
    manageCredentials: { type: Boolean, default: false },
    manageTasks: { type: Boolean, default: true },
    viewTaskStatus: { type: Boolean, default: true },
    viewCompletionNotes: { type: Boolean, default: true },
    viewCompletionImages: { type: Boolean, default: true },
    viewCheckInSummary: { type: Boolean, default: true },
    receiveMissedTaskAlerts: { type: Boolean, default: true },
    receiveMissedCheckInAlerts: { type: Boolean, default: true },
    sendSupportMessages: { type: Boolean, default: true },
    allowAdditionalCaregivers: { type: Boolean, default: false },
  },
  { _id: false }
);

const reminderPolicySchema = new mongoose.Schema(
  {
    enabled: { type: Boolean, default: true },
    rules: [
      {
        _id: false,
        ruleId: { type: String, required: true },
        relativeTo: { type: String, enum: ["start", "due"], required: true },
        offsetMinutes: { type: Number, required: true },
      },
    ],
    presentation: {
      soundKey: { type: String },
      vibrate: { type: Boolean, default: true },
      voiceAssetId: { type: mongoose.Schema.Types.ObjectId, ref: "MediaAsset" },
    },
    snooze: {
      enabled: { type: Boolean, default: true },
      allowedMinutes: [{ type: Number, min: 1 }],
      maxCount: { type: Number, default: 3, min: 0 },
    },
    missedAlert: {
      enabled: { type: Boolean, default: true },
      delayMinutes: { type: Number, default: 30, min: 0 },
    },
  },
  { _id: false }
);

module.exports = { permissionsSchema, reminderPolicySchema };
