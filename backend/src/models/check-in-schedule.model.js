const mongoose = require("mongoose");

/**
 * Per-Secondary-user daily check-in window. `missedAfterMinutes` is the
 * caregiver-configurable threshold the monitoring job uses to decide when a
 * check-in becomes overdue (Investigation Report: missed check-in alerts).
 */
const checkInScheduleSchema = new mongoose.Schema(
  {
    secondaryUserId: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
    managedByRelationshipId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "CareRelationship",
      required: true,
    },

    enabled: { type: Boolean, default: true },
    timezone: { type: String, required: true },
    timeMinute: { type: Number, min: 0, max: 1439, required: true },
    weekdays: [{ type: Number, min: 1, max: 7 }],

    reminderLeadMinutes: { type: Number, default: 15, min: 0, max: 720 },
    missedAfterMinutes: { type: Number, default: 60, min: 5, max: 1440 },
    missedAlertEnabled: { type: Boolean, default: true },

    revision: { type: Number, default: 1 },
    effectiveFrom: { type: Date, default: Date.now },
    disabledAt: { type: Date },
  },
  { timestamps: true, strict: "throw", optimisticConcurrency: true }
);

checkInScheduleSchema.index({ secondaryUserId: 1, enabled: 1 });
checkInScheduleSchema.index({ enabled: 1, timeMinute: 1 });
checkInScheduleSchema.index(
  { secondaryUserId: 1 },
  {
    unique: true,
    partialFilterExpression: { enabled: true },
    name: "one_enabled_schedule_per_secondary",
  }
);

module.exports =
  mongoose.models.CheckInSchedule ||
  mongoose.model("CheckInSchedule", checkInScheduleSchema, "checkInSchedules");
module.exports.checkInScheduleSchema = checkInScheduleSchema;
