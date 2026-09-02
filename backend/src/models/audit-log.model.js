const mongoose = require("mongoose");

/**
 * Append-only security/audit trail for the Admin module.
 *
 * PRIVACY: `ipHash` is an HMAC, never a raw IP. `metadata` must never carry
 * reflection text, completion notes, passwords or tokens.
 */
const auditLogSchema = new mongoose.Schema(
  {
    actorUserId: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
    actorRole: { type: String, enum: ["admin", "primary", "secondary", "system"], required: true },
    action: { type: String, required: true, maxlength: 80 },
    targetType: {
      type: String,
      enum: [
        "user",
        "relationship",
        "task",
        "task_occurrence",
        "check_in",
        "notification",
        "device",
        "media_asset",
        "report_export",
        "system_settings",
      ],
    },
    targetId: { type: mongoose.Schema.Types.ObjectId },
    result: { type: String, enum: ["success", "denied", "failed"], required: true },
    requestId: { type: String },
    ipHash: { type: String },
    metadata: { type: mongoose.Schema.Types.Mixed },
    occurredAt: { type: Date, default: Date.now },
  },
  { timestamps: true, strict: "throw" }
);

auditLogSchema.index({ occurredAt: -1 });
auditLogSchema.index({ actorUserId: 1, occurredAt: -1 });
auditLogSchema.index({ action: 1, result: 1, occurredAt: -1 });
auditLogSchema.index({ targetType: 1, targetId: 1, occurredAt: -1 });

module.exports =
  mongoose.models.AuditLog || mongoose.model("AuditLog", auditLogSchema, "auditLogs");
module.exports.auditLogSchema = auditLogSchema;
