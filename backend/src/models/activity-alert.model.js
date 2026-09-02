const mongoose = require("mongoose");

/**
 * Rule-based "Activity Alert" (Investigation Report objective 3: detect missed
 * or unusual behaviour).
 *
 * This is NOT a clinical or diagnostic signal. Every rule is a plain count or
 * ratio comparison against the user's own recent baseline, and every alert
 * carries `disclaimer` so the UI can never present it as medical advice.
 */
const activityAlertSchema = new mongoose.Schema(
  {
    secondaryUserId: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
    relationshipId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "CareRelationship",
      required: true,
    },

    rule: {
      type: String,
      enum: [
        "repeated_missed_tasks",
        "repeated_missed_check_ins",
        "missed_rate_above_baseline",
        "repeated_overdue_tasks",
      ],
      required: true,
    },
    severity: { type: String, enum: ["info", "attention"], default: "attention" },

    // The plain-language numbers behind the alert, e.g.
    // { observed: 4, threshold: 3, windowDays: 7, baselineRate: 0.1 }
    evidence: {
      windowDays: { type: Number, required: true },
      observed: { type: Number, required: true },
      threshold: { type: Number, required: true },
      baselineRate: { type: Number },
      observedRate: { type: Number },
    },

    summary: { type: String, required: true, maxlength: 200 },
    disclaimer: {
      type: String,
      required: true,
      default:
        "This is a record of app activity only. It is not medical advice or a diagnosis.",
    },

    windowStartLocalDate: { type: String, required: true },
    windowEndLocalDate: { type: String, required: true },

    status: {
      type: String,
      enum: ["open", "acknowledged", "resolved"],
      default: "open",
    },
    acknowledgedByUserId: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
    acknowledgedAt: { type: Date },

    dedupeKey: { type: String, required: true },
  },
  { timestamps: true, strict: "throw", optimisticConcurrency: true }
);

activityAlertSchema.index({ relationshipId: 1, status: 1, createdAt: -1 });
activityAlertSchema.index({ secondaryUserId: 1, createdAt: -1 });
activityAlertSchema.index({ dedupeKey: 1 }, { unique: true });

module.exports =
  mongoose.models.ActivityAlert ||
  mongoose.model("ActivityAlert", activityAlertSchema, "activityAlerts");
module.exports.activityAlertSchema = activityAlertSchema;
