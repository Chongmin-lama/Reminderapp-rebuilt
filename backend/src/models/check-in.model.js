const mongoose = require("mongoose");

const CHECK_IN_ANSWERS = Object.freeze({
  mood: ["very_good", "good", "okay", "low", "very_low"],
  energy: ["high", "normal", "low"],
  sleep: ["good", "average", "poor"],
  stress: ["not_stressed", "slightly_stressed", "very_stressed"],
  activities: ["completed", "partially_completed", "not_completed"],
});

/**
 * One daily check-in row per Secondary user per local date (unique index).
 *
 * PRIVACY: `reflection.visibility` is user-controlled. When it is "private"
 * the text must never leave the Secondary user's own responses -- not to the
 * caregiver, not to Admin, and never inside a notification preview.
 */
const checkInSchema = new mongoose.Schema(
  {
    secondaryUserId: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
    scheduleId: { type: mongoose.Schema.Types.ObjectId, ref: "CheckInSchedule", required: true },
    scheduleRevision: { type: Number, required: true },

    localDate: { type: String, required: true },
    timezone: { type: String, required: true },
    scheduledFor: { type: Date, required: true },
    dueAt: { type: Date, required: true },

    state: {
      type: String,
      enum: ["scheduled", "submitted", "missed", "cancelled"],
      default: "scheduled",
    },

    answers: {
      mood: { type: String, enum: CHECK_IN_ANSWERS.mood },
      energy: { type: String, enum: CHECK_IN_ANSWERS.energy },
      sleep: { type: String, enum: CHECK_IN_ANSWERS.sleep },
      stress: { type: String, enum: CHECK_IN_ANSWERS.stress },
      activities: { type: String, enum: CHECK_IN_ANSWERS.activities },
    },

    reflection: {
      text: { type: String, maxlength: 240 },
      visibility: { type: String, enum: ["private", "shared"], default: "private" },
      sharedWithRelationshipIds: [
        { type: mongoose.Schema.Types.ObjectId, ref: "CareRelationship" },
      ],
    },

    submittedAt: { type: Date },
    clientRecordedAt: { type: Date },
    serverReceivedAt: { type: Date },
    clientMutationId: { type: String },
    sourceDeviceId: { type: mongoose.Schema.Types.ObjectId, ref: "Device" },
  },
  { timestamps: true, strict: "throw", optimisticConcurrency: true }
);

checkInSchema.index({ secondaryUserId: 1, localDate: 1 }, { unique: true });
checkInSchema.index({ secondaryUserId: 1, submittedAt: -1 });
checkInSchema.index({ state: 1, dueAt: 1 }, { partialFilterExpression: { state: "scheduled" } });
checkInSchema.index(
  { secondaryUserId: 1, clientMutationId: 1 },
  { unique: true, partialFilterExpression: { clientMutationId: { $type: "string" } } }
);

module.exports = mongoose.models.CheckIn || mongoose.model("CheckIn", checkInSchema, "checkIns");
module.exports.checkInSchema = checkInSchema;
module.exports.CHECK_IN_ANSWERS = CHECK_IN_ANSWERS;
