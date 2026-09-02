const { randomUUID, createHash } = require("node:crypto");
const env = require("../config/env");
const MediaAsset = require("../models/media-asset.model");
const ApiError = require("../utils/api-error");
const auditService = require("./audit.service");
const accessControl = require("./access-control.service");
const { getStorageDriver } = require("./storage");
const { detectFileType, isImage, isAudio } = require("./storage/file-type");

/**
 * File uploads.
 *
 * Rules enforced here, all of which the report's security section requires:
 *   - the client filename is discarded entirely; the key is server-generated
 *   - the declared MIME type is only believed when the magic bytes agree
 *   - each purpose has its own type allowlist and size limit
 *   - the asset row is written after the bytes land, so a half-written upload
 *     never appears as a usable attachment
 */

const PURPOSE_RULES = Object.freeze({
  profile_image: { kind: "image", maxBytes: () => env.maxImageBytes },
  task_attachment: { kind: "image", maxBytes: () => env.maxImageBytes },
  completion_proof: { kind: "image", maxBytes: () => env.maxImageBytes },
  voice_reminder: { kind: "audio", maxBytes: () => env.maxAudioBytes },
  report_export: { kind: "any", maxBytes: () => env.maxImageBytes },
});

function validationError(message, field = "file") {
  return new ApiError(400, "INVALID_UPLOAD", message, { [field]: message });
}

/**
 * Builds a storage key from server-controlled parts only.
 * Example: completion_proof/2026/06/3f2a....jpg
 */
function buildStorageKey(purpose, extension, now = new Date()) {
  const year = now.getUTCFullYear();
  const month = String(now.getUTCMonth() + 1).padStart(2, "0");
  return `${purpose}/${year}/${month}/${randomUUID()}.${extension}`;
}

async function uploadFile({ buffer, declaredMimeType, purpose, relationshipId, durationSeconds }, actor, context) {
  const rules = PURPOSE_RULES[purpose];
  if (!rules) throw validationError("That upload purpose is not supported.", "purpose");

  if (!Buffer.isBuffer(buffer) || !buffer.length) {
    throw validationError("The file is empty.");
  }

  const limit = rules.maxBytes();
  if (buffer.length > limit) {
    throw new ApiError(
      413,
      "FILE_TOO_LARGE",
      `Files must be ${Math.floor(limit / 1024 / 1024)} MB or smaller.`,
      { file: "This file is too large." }
    );
  }

  // The header is a claim; the bytes are the evidence.
  const detected = detectFileType(buffer);
  if (!detected) {
    throw validationError("That file type is not supported.");
  }

  if (declaredMimeType && declaredMimeType !== detected.mimeType) {
    // Tolerate the common m4a/aac aliasing, reject everything else.
    const audioAlias =
      isAudio(detected.mimeType) && String(declaredMimeType).startsWith("audio/");
    if (!audioAlias) {
      throw validationError("The file contents do not match the file type you sent.");
    }
  }

  if (rules.kind === "image" && !isImage(detected.mimeType)) {
    throw validationError("Upload a photo (JPEG, PNG or WebP).");
  }
  if (rules.kind === "audio" && !isAudio(detected.mimeType)) {
    throw validationError("Upload an audio recording.");
  }

  if (purpose === "voice_reminder" && durationSeconds > env.maxVoiceSeconds) {
    throw validationError(
      `Voice reminders must be ${env.maxVoiceSeconds} seconds or shorter.`,
      "durationSeconds"
    );
  }

  // A caregiver may only attach a file to a relationship they participate in.
  if (relationshipId) {
    await accessControl.requireRelationshipById(relationshipId, actor);
  }

  const storageKey = buildStorageKey(purpose, detected.extension);
  const driver = getStorageDriver();

  await driver.put(storageKey, buffer);

  let asset;
  try {
    asset = await MediaAsset.create({
      ownerUserId: actor.userId,
      relationshipId,
      purpose,
      provider: driver.name,
      storageKey,
      mimeType: detected.mimeType,
      sizeBytes: buffer.length,
      durationSeconds,
      sha256: createHash("sha256").update(buffer).digest("hex"),
      status: "ready",
    });
  } catch (error) {
    // Never leave bytes on disk with no row pointing at them.
    await driver.remove(storageKey).catch(() => {});
    throw error;
  }

  await auditService.record({
    actorUserId: actor.userId,
    actorRole: actor.role,
    action: "media.upload",
    targetType: "media_asset",
    targetId: asset._id,
    result: "success",
    requestId: context.requestId,
    ip: context.ip,
    metadata: { purpose, sizeBytes: buffer.length, mimeType: detected.mimeType },
  });

  return { asset: toAssetView(asset) };
}

function toAssetView(asset) {
  return {
    id: String(asset._id),
    purpose: asset.purpose,
    mimeType: asset.mimeType,
    sizeBytes: asset.sizeBytes,
    durationSeconds: asset.durationSeconds,
    createdAt: asset.createdAt,
  };
}

/**
 * Streams a file back, but only to someone entitled to see it.
 *
 * A completion photo belongs to the Secondary user who took it and to the
 * caregivers they have granted viewCompletionImages. Everyone else gets a 404.
 */
async function readFile(assetId, actor) {
  const asset = await MediaAsset.findById(assetId);
  if (!asset || asset.status === "deleted") accessControl.denyAsNotFound();

  const isOwner = String(asset.ownerUserId) === String(actor.userId);

  if (!isOwner) {
    if (!asset.relationshipId) accessControl.denyAsNotFound();

    const permission =
      asset.purpose === "completion_proof" ? "viewCompletionImages" : undefined;

    await accessControl.requireRelationshipById(asset.relationshipId, actor, { permission });
  }

  const driver = getStorageDriver();
  const buffer = await driver.get(asset.storageKey);

  return { buffer, mimeType: asset.mimeType, sizeBytes: asset.sizeBytes };
}

async function deleteFile(assetId, actor, context) {
  const asset = await MediaAsset.findById(assetId);
  if (!asset || asset.status === "deleted") accessControl.denyAsNotFound();

  // Only the uploader may delete their own file.
  if (String(asset.ownerUserId) !== String(actor.userId)) accessControl.denyAsNotFound();

  asset.status = "deleted";
  asset.deletedAt = new Date();
  await asset.save();

  await getStorageDriver().remove(asset.storageKey).catch(() => {});

  await auditService.record({
    actorUserId: actor.userId,
    actorRole: actor.role,
    action: "media.delete",
    targetType: "media_asset",
    targetId: asset._id,
    result: "success",
    requestId: context.requestId,
    ip: context.ip,
  });

  return { deleted: true };
}

module.exports = {
  uploadFile,
  readFile,
  deleteFile,
  buildStorageKey,
  toAssetView,
  PURPOSE_RULES,
};
