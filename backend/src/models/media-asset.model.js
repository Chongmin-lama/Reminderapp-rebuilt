const mongoose = require("mongoose");

/**
 * Storage-provider-agnostic file record. `provider` is "local" during
 * development (backend/uploads) and can become "s3" later without any change
 * to callers -- see services/storage/ for the swappable driver.
 *
 * The original client filename is deliberately NOT stored; `storageKey` is
 * always server-generated.
 */
const mediaAssetSchema = new mongoose.Schema(
  {
    ownerUserId: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
    relationshipId: { type: mongoose.Schema.Types.ObjectId, ref: "CareRelationship" },

    purpose: {
      type: String,
      enum: [
        "profile_image",
        "task_attachment",
        "completion_proof",
        "voice_reminder",
        "report_export",
      ],
      required: true,
    },

    provider: { type: String, enum: ["local", "s3"], default: "local" },
    storageKey: { type: String, required: true },
    mimeType: { type: String, required: true },
    sizeBytes: { type: Number, required: true, min: 0 },
    durationSeconds: { type: Number, min: 0 },
    sha256: { type: String },

    status: { type: String, enum: ["pending", "ready", "deleted"], default: "pending" },
    deletedAt: { type: Date },
  },
  { timestamps: true, strict: "throw", optimisticConcurrency: true }
);

mediaAssetSchema.index({ storageKey: 1 }, { unique: true });
mediaAssetSchema.index({ ownerUserId: 1, createdAt: -1 });
mediaAssetSchema.index({ relationshipId: 1, purpose: 1, createdAt: -1 });

module.exports =
  mongoose.models.MediaAsset ||
  mongoose.model("MediaAsset", mediaAssetSchema, "mediaAssets");
module.exports.mediaAssetSchema = mediaAssetSchema;
