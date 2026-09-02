const mongoose = require("mongoose");
const { permissionsSchema, reminderPolicySchema } = require("./shared.schemas");

/**
 * The care relationship is the authorization boundary between a Primary user
 * (caregiver) and a Secondary user (care receiver). Every task, occurrence,
 * check-in read and report must be scoped through an ACTIVE relationship.
 *
 * `careRole: supporter` supports the Investigation Report's collaborative-care
 * research gap: additional caregivers may be linked to the same Secondary user
 * when permissions.allowAdditionalCaregivers is enabled.
 */
const careRelationshipSchema = new mongoose.Schema(
  {
    primaryUserId: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
    secondaryUserId: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
    careRole: { type: String, enum: ["owner", "supporter"], default: "owner" },
    relationshipLabel: { type: String, required: true, minlength: 1, maxlength: 50 },
    status: {
      type: String,
      enum: ["pending_consent", "active", "paused", "revoked"],
      default: "pending_consent",
    },
    consent: {
      assertedByPrimaryAt: { type: Date },
      confirmedBySecondaryAt: { type: Date },
      policyVersion: { type: String, required: true },
      revokedAt: { type: Date },
    },
    permissions: { type: permissionsSchema, default: () => ({}) },
    taskDefaults: {
      reminderPolicy: { type: reminderPolicySchema },
    },
    pausedAt: { type: Date },
    pausedByUserId: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
    revokedAt: { type: Date },
  },
  { timestamps: true, strict: "throw", optimisticConcurrency: true }
);

careRelationshipSchema.index({ primaryUserId: 1, secondaryUserId: 1 }, { unique: true });
careRelationshipSchema.index({ primaryUserId: 1, status: 1, updatedAt: -1 });
careRelationshipSchema.index({ secondaryUserId: 1, status: 1 });

// Exactly one owner per Secondary user; supporters are additional caregivers.
careRelationshipSchema.index(
  { secondaryUserId: 1, careRole: 1 },
  {
    unique: true,
    partialFilterExpression: { careRole: "owner" },
    name: "one_owner_per_secondary",
  }
);

module.exports =
  mongoose.models.CareRelationship ||
  mongoose.model("CareRelationship", careRelationshipSchema, "careRelationships");
module.exports.careRelationshipSchema = careRelationshipSchema;
