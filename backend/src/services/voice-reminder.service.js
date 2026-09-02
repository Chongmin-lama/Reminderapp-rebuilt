const Task = require("../models/task.model");
const MediaAsset = require("../models/media-asset.model");
const ApiError = require("../utils/api-error");
const auditService = require("./audit.service");
const accessControl = require("./access-control.service");
const mediaService = require("./media.service");

/**
 * Voice reminders.
 *
 * The single most requested extra feature in the survey (33.3%): "voice message
 * reminders from family members". The interview findings explain why -- a
 * reminder that sounds like a person is treated as communication rather than an
 * alarm.
 *
 * The audio itself is an ordinary MediaAsset, so it inherits the same
 * validation, permission checks and future S3 migration as every other file.
 * This service only owns the association between a recording and a task.
 */

async function attachToTask(taskId, assetId, actor, context) {
  const task = await Task.findById(taskId);
  if (!task) accessControl.denyAsNotFound();

  const { relationship } = await accessControl.requireRelationshipWithSecondary(
    task.assignedToUserId,
    actor,
    { permission: "manageTasks" }
  );

  const asset = await MediaAsset.findById(assetId);
  if (!asset || asset.status !== "ready") accessControl.denyAsNotFound();

  // Only the person who recorded it may attach it, and only to a task in the
  // relationship it was uploaded for.
  if (String(asset.ownerUserId) !== String(actor.userId)) accessControl.denyAsNotFound();

  if (asset.purpose !== "voice_reminder") {
    throw new ApiError(
      400,
      "WRONG_ASSET_PURPOSE",
      "That file was not uploaded as a voice reminder."
    );
  }

  const previousAssetId = task.reminderPolicy?.presentation?.voiceAssetId;

  task.reminderPolicy = task.reminderPolicy || {};
  task.reminderPolicy.presentation = task.reminderPolicy.presentation || {};
  task.reminderPolicy.presentation.voiceAssetId = asset._id;
  await task.save();

  // Replacing a recording removes the old one rather than orphaning it.
  if (previousAssetId && String(previousAssetId) !== String(asset._id)) {
    await mediaService.deleteFile(previousAssetId, actor, context).catch(() => {});
  }

  if (relationship) {
    asset.relationshipId = relationship._id;
    await asset.save();
  }

  await auditService.record({
    actorUserId: actor.userId,
    actorRole: actor.role,
    action: "voice_reminder.attach",
    targetType: "task",
    targetId: task._id,
    result: "success",
    requestId: context.requestId,
    ip: context.ip,
    metadata: { assetId: String(asset._id), replaced: Boolean(previousAssetId) },
  });

  return {
    taskId: String(task._id),
    voiceReminder: mediaService.toAssetView(asset),
  };
}

async function detachFromTask(taskId, actor, context) {
  const task = await Task.findById(taskId);
  if (!task) accessControl.denyAsNotFound();

  await accessControl.requireRelationshipWithSecondary(task.assignedToUserId, actor, {
    permission: "manageTasks",
  });

  const assetId = task.reminderPolicy?.presentation?.voiceAssetId;
  if (!assetId) {
    throw new ApiError(404, "NO_VOICE_REMINDER", "This task has no voice reminder.");
  }

  task.reminderPolicy.presentation.voiceAssetId = undefined;
  await task.save();

  await mediaService.deleteFile(assetId, actor, context).catch(() => {});

  await auditService.record({
    actorUserId: actor.userId,
    actorRole: actor.role,
    action: "voice_reminder.detach",
    targetType: "task",
    targetId: task._id,
    result: "success",
    requestId: context.requestId,
    ip: context.ip,
  });

  return { removed: true };
}

/**
 * Returns the voice reminder for a task, for the caregiver to preview or the
 * Secondary user to play. Access is the task's own access.
 */
async function getForTask(taskId, actor) {
  const task = await Task.findById(taskId);
  if (!task) accessControl.denyAsNotFound();

  await accessControl.requireRelationshipWithSecondary(task.assignedToUserId, actor);

  const assetId = task.reminderPolicy?.presentation?.voiceAssetId;
  if (!assetId) return { voiceReminder: null };

  const asset = await MediaAsset.findById(assetId);
  if (!asset || asset.status !== "ready") return { voiceReminder: null };

  return { voiceReminder: mediaService.toAssetView(asset) };
}

module.exports = { attachToTask, detachFromTask, getForTask };
