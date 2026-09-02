const mongoose = require("mongoose");

/**
 * One dated instance of a Task. `completion` is embedded because it is always
 * read with its occurrence and is written exactly once by the Secondary user.
 *
 * A reminder being DISPLAYED never changes state. Only an explicit action by
 * the assigned Secondary user writes `completion` -- this is the Investigation
 * Report's "task completion verification" research gap.
 */
const taskOccurrenceSchema = new mongoose.Schema(
  {
    taskId: { type: mongoose.Schema.Types.ObjectId, ref: "Task", required: true },
    relationshipId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "CareRelationship",
      required: true,
    },
    assignedToUserId: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },

    scheduleRevision: { type: Number, required: true },
    localDate: { type: String, required: true }, // YYYY-MM-DD in the task timezone
    scheduledStartAt: { type: Date, required: true },
    dueAt: { type: Date, required: true },

    // Denormalised so history stays readable after the parent task is edited.
    snapshot: {
      title: String,
      category: String,
      priority: { type: String, enum: ["normal", "high"] },
    },

    state: {
      type: String,
      enum: ["scheduled", "completed", "unable", "missed", "cancelled"],
      default: "scheduled",
    },

    remindersPaused: { type: Boolean, default: false },
    snoozedUntil: { type: Date },
    snoozeCount: { type: Number, default: 0 },
    missedAt: { type: Date },

    completion: {
      outcome: { type: String, enum: ["completed", "unable"] },
      completedAt: { type: Date },
      clientRecordedAt: { type: Date },
      serverReceivedAt: { type: Date },
      timing: { type: String, enum: ["on_time", "late"] },
      note: { type: String, maxlength: 200 },
      imageAssetId: { type: mongoose.Schema.Types.ObjectId, ref: "MediaAsset" },
      sharedWithRelationshipIds: [
        { type: mongoose.Schema.Types.ObjectId, ref: "CareRelationship" },
      ],
      clientMutationId: { type: String },
      sourceDeviceId: { type: mongoose.Schema.Types.ObjectId, ref: "Device" },
    },
  },
  { timestamps: true, strict: "throw", optimisticConcurrency: true }
);

taskOccurrenceSchema.index({ taskId: 1, scheduledStartAt: 1 }, { unique: true });
taskOccurrenceSchema.index({ assignedToUserId: 1, state: 1, scheduledStartAt: 1 });
taskOccurrenceSchema.index({ relationshipId: 1, scheduledStartAt: -1 });
taskOccurrenceSchema.index({ assignedToUserId: 1, localDate: 1 });
taskOccurrenceSchema.index(
  { state: 1, dueAt: 1 },
  { partialFilterExpression: { state: "scheduled" } }
);
// Offline-safe replay: the same client mutation can never double-complete.
taskOccurrenceSchema.index(
  { "completion.clientMutationId": 1 },
  {
    unique: true,
    partialFilterExpression: { "completion.clientMutationId": { $type: "string" } },
  }
);

module.exports =
  mongoose.models.TaskOccurrence ||
  mongoose.model("TaskOccurrence", taskOccurrenceSchema, "taskOccurrences");
module.exports.taskOccurrenceSchema = taskOccurrenceSchema;
