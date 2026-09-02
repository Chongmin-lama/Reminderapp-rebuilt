const mongoose = require("mongoose");
const { reminderPolicySchema } = require("./shared.schemas");

const TASK_CATEGORIES = Object.freeze([
  "medication",
  "meal",
  "exercise",
  "appointment",
  "household",
  "personal_care",
  "general",
]);

/**
 * A Task is the recurring RULE. Individual dated instances live in
 * taskOccurrences so that historical completion stays queryable even when the
 * rule is later edited, paused or deleted.
 */
const taskSchema = new mongoose.Schema(
  {
    relationshipId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "CareRelationship",
      required: true,
    },
    createdByUserId: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
    assignedToUserId: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },

    title: { type: String, required: true, maxlength: 120 },
    description: { type: String, maxlength: 1000 },

    category: { type: String, enum: TASK_CATEGORIES, default: "general" },
    priority: { type: String, enum: ["normal", "high"], default: "normal" },

    schedule: {
      timezone: { type: String, required: true },
      startLocalDate: { type: String, required: true }, // YYYY-MM-DD
      startMinute: { type: Number, min: 0, max: 1439, required: true },
      dueOffsetMinutes: { type: Number, default: 0 },
      revision: { type: Number, default: 1 },
      recurrence: {
        frequency: {
          type: String,
          enum: ["none", "daily", "weekly", "monthly"],
          default: "none",
        },
        interval: { type: Number, default: 1, min: 1 },
        weekdays: [{ type: Number, min: 1, max: 7 }], // 1=Mon .. 7=Sun
        monthDays: [{ type: Number, min: 1, max: 31 }],
        untilLocalDate: { type: String },
        occurrenceCount: { type: Number },
        monthOverflowPolicy: { type: String, enum: ["skip", "last_day"] },
      },
    },

    reminderPolicy: { type: reminderPolicySchema, default: () => ({}) },

    requireCompletionImage: { type: Boolean, default: false },
    attachmentAssetIds: [{ type: mongoose.Schema.Types.ObjectId, ref: "MediaAsset" }],

    revision: { type: Number, default: 1 },
    state: { type: String, enum: ["active", "paused", "archived"], default: "active" },
    archivedAt: { type: Date },
    deletedAt: { type: Date },
  },
  { timestamps: true, strict: "throw", optimisticConcurrency: true }
);

taskSchema.index({ assignedToUserId: 1, state: 1, updatedAt: -1 });
taskSchema.index({ createdByUserId: 1, assignedToUserId: 1, updatedAt: -1 });
taskSchema.index({ relationshipId: 1, state: 1 });
taskSchema.index({ title: "text", description: "text" });

module.exports = mongoose.models.Task || mongoose.model("Task", taskSchema, "tasks");
module.exports.taskSchema = taskSchema;
module.exports.TASK_CATEGORIES = TASK_CATEGORIES;
