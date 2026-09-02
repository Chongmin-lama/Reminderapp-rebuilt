const mongoose = require("mongoose");

/**
 * Metadata for a generated PDF/CSV report. The generated file itself is a
 * MediaAsset, so export storage moves to S3 with everything else.
 */
const reportExportSchema = new mongoose.Schema(
  {
    requestedByUserId: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
    relationshipId: { type: mongoose.Schema.Types.ObjectId, ref: "CareRelationship" },
    secondaryUserId: { type: mongoose.Schema.Types.ObjectId, ref: "User" },

    reportType: { type: String, enum: ["daily", "weekly", "monthly", "custom"], required: true },
    format: { type: String, enum: ["pdf", "csv"], required: true },
    rangeStart: { type: Date, required: true },
    rangeEnd: { type: Date, required: true },
    timezone: { type: String, required: true },

    status: { type: String, enum: ["queued", "processing", "ready", "failed"], default: "queued" },
    assetId: { type: mongoose.Schema.Types.ObjectId, ref: "MediaAsset" },
    failureCode: { type: String },

    completedAt: { type: Date },
    expiresAt: { type: Date, required: true },
  },
  { timestamps: true, strict: "throw", optimisticConcurrency: true }
);

reportExportSchema.index({ requestedByUserId: 1, createdAt: -1 });
reportExportSchema.index({ status: 1, createdAt: 1 });
reportExportSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

module.exports =
  mongoose.models.ReportExport ||
  mongoose.model("ReportExport", reportExportSchema, "reportExports");
module.exports.reportExportSchema = reportExportSchema;
