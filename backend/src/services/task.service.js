const Task = require("../models/task.model");
const TaskOccurrence = require("../models/task-occurrence.model");
const CareRelationship = require("../models/care-relationship.model");
const MediaAsset = require("../models/media-asset.model");
const User = require("../models/user.model");
const Notification = require("../models/notification.model");
const env = require("../config/env");
const ApiError = require("../utils/api-error");
const auditService = require("./audit.service");
const accessControl = require("./access-control.service");
const recurrence = require("./recurrence.service");
const mediaService = require("./media.service");
const { sendEmail } = require("./transports/email.transport");

/**
 * Tasks and their dated occurrences.
 *
 * The Investigation Report's first research gap is that existing reminder apps
 * "only alert with no proof", forcing caregivers to follow up manually. The
 * rule enforced throughout this file is therefore:
 *
 *   Displaying a reminder NEVER changes state.
 *   Only an explicit action by the assigned Secondary user writes a completion.
 *
 * Occurrences are materialised ahead of time in a bounded horizon so that
 * "what is due today" is a simple indexed query rather than a recomputation,
 * and so a completed occurrence survives a later edit to the parent task.
 */

const MATERIALISATION_HORIZON_DAYS = 60;

function defaultReminderPolicy(input) {
  return (
    input || {
      enabled: true,
      rules: [
        { ruleId: "task-start", relativeTo: "start", offsetMinutes: 0 },
        { ruleId: "task-due", relativeTo: "due", offsetMinutes: 0 },
      ],
      presentation: { vibrate: true },
      snooze: { enabled: true, maxCount: 3 },
      missedAlert: { enabled: true, delayMinutes: 30 },
    }
  );
}

function toTaskView(task) {
  return {
    id: String(task._id),
    relationshipId: String(task.relationshipId),
    assignedToUserId: String(task.assignedToUserId),
    createdByUserId: String(task.createdByUserId),
    title: task.title,
    description: task.description,
    category: task.category,
    priority: task.priority,
    schedule: task.schedule,
    reminderPolicy: task.reminderPolicy,
    requireCompletionImage: task.requireCompletionImage,
    state: task.state,
    createdAt: task.createdAt,
    updatedAt: task.updatedAt,
  };
}

/**
 * Occurrence view. `canSeeDetail` controls whether a caregiver receives the
 * completion note and proof image, honouring the per-relationship permission
 * flags the Secondary user granted.
 */
function toOccurrenceView(
  occurrence,
  { canSeeNotes = true, canSeeImages = true } = {},
) {
  const completion = occurrence.completion || {};
  const hasCompletion = Boolean(completion.outcome);

  return {
    id: String(occurrence._id),
    taskId: String(occurrence.taskId),
    localDate: occurrence.localDate,
    scheduledStartAt: occurrence.scheduledStartAt,
    dueAt: occurrence.dueAt,
    state: occurrence.state,
    title: occurrence.snapshot?.title,
    category: occurrence.snapshot?.category,
    priority: occurrence.snapshot?.priority,
    snoozedUntil: occurrence.snoozedUntil,
    snoozeCount: occurrence.snoozeCount,
    missedAt: occurrence.missedAt,
    completion: hasCompletion
      ? {
          outcome: completion.outcome,
          completedAt: completion.completedAt,
          timing: completion.timing,
          completedByUserId: String(occurrence.assignedToUserId),
          note: canSeeNotes ? completion.note : undefined,
          imageAssetId:
            canSeeImages && completion.imageAssetId
              ? String(completion.imageAssetId)
              : undefined,
          noteWithheld: Boolean(completion.note) && !canSeeNotes,
          imageWithheld: Boolean(completion.imageAssetId) && !canSeeImages,
        }
      : undefined,
  };
}

/**
 * Links an uploaded voice recording to a task during create/update.
 *
 * `input.voiceAssetId` semantics:
 *   - undefined → leave the existing recording untouched,
 *   - null     → remove the current recording entirely,
 *   - an id    → attach that recording, replacing any previous one.
 *
 * The asset must be ready, must be a voice reminder, and must belong to the
 * caller. It is linked to the task's relationship so the care receiver can
 * read it back. Replacing or clearing deletes the superseded file.
 */
async function applyVoiceReminder(task, input, actor, context) {
  if (input.voiceAssetId === undefined) return;

  task.reminderPolicy = task.reminderPolicy || defaultReminderPolicy();
  task.reminderPolicy.presentation = task.reminderPolicy.presentation || {};
  const previousAssetId = task.reminderPolicy.presentation.voiceAssetId;

  const clearRequested = input.voiceAssetId === null;
  const nextAssetId = clearRequested ? undefined : String(input.voiceAssetId);

  if (nextAssetId && previousAssetId && String(previousAssetId) === nextAssetId) {
    return;
  }

  if (clearRequested) {
    task.reminderPolicy.presentation.voiceAssetId = undefined;
    if (previousAssetId) {
      await mediaService
        .deleteFile(String(previousAssetId), actor, context)
        .catch(() => {});
    }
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
    return;
  }

  const asset = await MediaAsset.findById(nextAssetId);
  if (!asset || asset.status !== "ready") {
    throw new ApiError(
      400,
      "VOICE_ASSET_NOT_FOUND",
      "That recording does not exist or is not ready yet.",
    );
  }
  if (asset.purpose !== "voice_reminder") {
    throw new ApiError(
      400,
      "WRONG_ASSET_PURPOSE",
      "That file is not a voice reminder.",
    );
  }
  if (String(asset.ownerUserId) !== String(actor.userId)) {
    throw new ApiError(
      400,
      "NOT_YOUR_RECORDING",
      "Only the person who recorded it may attach it.",
    );
  }

  task.reminderPolicy.presentation.voiceAssetId = asset._id;

  if (task.relationshipId && !asset.relationshipId) {
    asset.relationshipId = task.relationshipId;
    await asset.save();
  }

  if (previousAssetId && String(previousAssetId) !== String(asset._id)) {
    await mediaService
      .deleteFile(String(previousAssetId), actor, context)
      .catch(() => {});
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
}

/**
 * Creates or refreshes occurrence rows for a task inside the horizon.
 *
 * Uses one bulk upsert keyed on (taskId, scheduledStartAt), which the unique
 * index enforces, so repeated runs are idempotent and a completed occurrence is
 * never overwritten.
 */
async function materialiseOccurrences(
  task,
  { fromLocalDate, toLocalDate } = {},
) {
  if (task.state !== "active") return 0;

  const timezone = task.schedule.timezone;
  const start = fromLocalDate || recurrence.currentLocalDate(timezone);
  const end =
    toLocalDate || recurrence.addLocalDays(start, MATERIALISATION_HORIZON_DAYS);

  // Safety net for one-time tasks: a client that computed the calendar date
  // wrongly (e.g. UTC instead of the user's timezone) can stamp a startLocalDate
  // that is already in the past. expandLocalDates drops such dates entirely, so
  // the task would silently vanish from every dashboard. Anchor it to today's
  // date in the task's own timezone instead. Repeating tasks already step from
  // their anchor and are unaffected; a genuinely future date is untouched.
  const schedule = task.schedule.recurrence?.frequency === "none"
    ? {
        ...task.schedule,
        ...(task.schedule.startLocalDate < start
          ? { startLocalDate: start }
          : {}),
      }
    : task.schedule;
  const taskForRun = schedule === task.schedule ? task : { ...task, schedule };

  const planned = recurrence.buildOccurrences(taskForRun, {
    fromLocalDate: start,
    toLocalDate: end,
  });

  if (!planned.length) return 0;

  const operations = planned.map((item) => ({
    updateOne: {
      filter: { taskId: task._id, scheduledStartAt: item.scheduledStartAt },
      update: {
        $setOnInsert: {
          taskId: task._id,
          relationshipId: task.relationshipId,
          assignedToUserId: task.assignedToUserId,
          scheduleRevision: item.scheduleRevision,
          localDate: item.localDate,
          scheduledStartAt: item.scheduledStartAt,
          dueAt: item.dueAt,
          snapshot: {
            title: task.title,
            category: task.category,
            priority: task.priority,
          },
          state: "scheduled",
          snoozeCount: 0,
          remindersPaused: false,
        },
      },
      upsert: true,
    },
  }));

  const result = await TaskOccurrence.bulkWrite(operations, { ordered: false });
  return result.upsertedCount || 0;
}

async function createTask(input, actor, context) {
  const { relationship } = await accessControl.requireRelationshipWithSecondary(
    input.assignedToUserId,
    actor,
    { permission: "manageTasks" },
  );

  const task = await Task.create({
    relationshipId: relationship._id,
    createdByUserId: actor.userId,
    assignedToUserId: input.assignedToUserId,
    title: input.title,
    description: input.description,
    category: input.category,
    priority: input.priority,
    schedule: input.schedule,
    reminderPolicy: defaultReminderPolicy(input.reminderPolicy),
    requireCompletionImage: input.requireCompletionImage,
    state: "active",
  });

  if (input.voiceAssetId !== undefined) {
    await applyVoiceReminder(task, input, actor, context);
    await task.save();
  }

  const created = await materialiseOccurrences(task);

  await auditService.record({
    actorUserId: actor.userId,
    actorRole: actor.role,
    action: "task.create",
    targetType: "task",
    targetId: task._id,
    result: "success",
    requestId: context.requestId,
    ip: context.ip,
    metadata: { category: task.category, occurrencesCreated: created },
  });

  return { task: toTaskView(task), occurrencesCreated: created };
}

async function listTasks(filters, actor) {
  const secondaryUserIds = await accessControl.listAccessibleSecondaryUserIds(
    actor,
    {
      permission: actor.role === "primary" ? "viewTaskStatus" : undefined,
    },
  );

  if (!secondaryUserIds.length) return { tasks: [], total: 0 };

  const query = {
    assignedToUserId: filters.assignedToUserId
      ? {
          $in: secondaryUserIds.filter(
            (id) => String(id) === String(filters.assignedToUserId),
          ),
        }
      : { $in: secondaryUserIds },
    deletedAt: { $exists: false },
  };

  if (filters.state) query.state = filters.state;
  if (filters.category) query.category = filters.category;

  const [tasks, total] = await Promise.all([
    Task.find(query)
      .sort({ updatedAt: -1 })
      .skip(filters.offset || 0)
      .limit(filters.limit || 20),
    Task.countDocuments(query),
  ]);

  return { tasks: tasks.map(toTaskView), total };
}

async function getTask(taskId, actor) {
  const task = await Task.findById(taskId);
  if (!task) accessControl.denyAsNotFound();
  await accessControl.requireRelationshipWithSecondary(
    task.assignedToUserId,
    actor,
    {
      permission: "viewTaskStatus",
    },
  );
  return { task: toTaskView(task) };
}

async function updateTask(taskId, input, actor, context) {
  const task = await Task.findById(taskId);
  if (!task) accessControl.denyAsNotFound();
  await accessControl.requireRelationshipWithSecondary(
    task.assignedToUserId,
    actor,
    {
      permission: "manageTasks",
    },
  );

  const previousVoiceAssetId = task.reminderPolicy?.presentation?.voiceAssetId;

  const previousStartMinute = task.schedule.startMinute;
  task.title = input.title;
  task.description = input.description;
  task.category = input.category;
  task.priority = input.priority;
  task.schedule = {
    ...input.schedule,
    revision: (task.schedule.revision || 1) + 1,
  };
  task.requireCompletionImage = input.requireCompletionImage;
  task.reminderPolicy = defaultReminderPolicy(input.reminderPolicy);
  task.reminderPolicy.presentation = task.reminderPolicy.presentation || {};
  // Editing a task must not silently drop the saved recording.
  task.reminderPolicy.presentation.voiceAssetId = previousVoiceAssetId || undefined;
  if (input.voiceAssetId !== undefined) {
    await applyVoiceReminder(task, input, actor, context);
  }
  task.revision += 1;
  await task.save();

  await TaskOccurrence.deleteMany({ taskId: task._id, state: "scheduled" });
  const occurrencesCreated = await materialiseOccurrences(task);

  await auditService.record({
    actorUserId: actor.userId,
    actorRole: actor.role,
    action: "task.update",
    targetType: "task",
    targetId: task._id,
    result: "success",
    requestId: context.requestId,
    ip: context.ip,
    metadata: { previousStartMinute, occurrencesCreated },
  });

  return { task: toTaskView(task), occurrencesCreated };
}

/**
 * The day view both roles read: the Secondary user's "today" list and the
 * caregiver's monitoring view are the same query with different permissions.
 */
async function listOccurrences(filters, actor) {
  const secondaryUserIds = await accessControl.listAccessibleSecondaryUserIds(
    actor,
    {
      permission: actor.role === "primary" ? "viewTaskStatus" : undefined,
    },
  );

  if (!secondaryUserIds.length) return { occurrences: [], total: 0 };

  const targetIds = filters.assignedToUserId
    ? secondaryUserIds.filter(
        (id) => String(id) === String(filters.assignedToUserId),
      )
    : secondaryUserIds;

  if (!targetIds.length) accessControl.denyAsNotFound();

  const query = { assignedToUserId: { $in: targetIds } };

  if (filters.localDate) query.localDate = filters.localDate;
  else if (filters.fromLocalDate || filters.toLocalDate) {
    query.localDate = {};
    if (filters.fromLocalDate) query.localDate.$gte = filters.fromLocalDate;
    if (filters.toLocalDate) query.localDate.$lte = filters.toLocalDate;
  }

  if (filters.state) query.state = filters.state;

  // Permission flags are per-relationship, so resolve them once per care link.
  const relationships = await CareRelationship.find({
    _id: { $in: await distinctRelationshipIds(query) },
  }).select("permissions");
  const permissionsById = new Map(
    relationships.map((item) => [String(item._id), item.permissions || {}]),
  );

  const [occurrences, total] = await Promise.all([
    TaskOccurrence.find(query)
      .sort({ scheduledStartAt: 1 })
      .skip(filters.offset || 0)
      .limit(filters.limit || 100),
    TaskOccurrence.countDocuments(query),
  ]);

  const isOwner = actor.role === "secondary";

  return {
    occurrences: occurrences.map((occurrence) => {
      const permissions =
        permissionsById.get(String(occurrence.relationshipId)) || {};
      return toOccurrenceView(occurrence, {
        canSeeNotes: isOwner || permissions.viewCompletionNotes !== false,
        canSeeImages: isOwner || permissions.viewCompletionImages !== false,
      });
    }),
    total,
  };
}

async function distinctRelationshipIds(query) {
  return TaskOccurrence.distinct("relationshipId", query);
}

/**
 * Notifies the caregiver the moment their care receiver records a completion.
 *
 * Deliberately not routed through the notification engine: the request was for
 * a direct notification on completion without preference or quiet-hour gating.
 * The in-app record is always written so the caregiver's notification history
 * stays complete; the email is sent when SMTP is configured. The work is
 * fire-and-forget so a slow SMTP server never delays the completion
 * confirmation in the app, and it is skipped entirely in tests.
 */
async function notifyCaregiverOfCompletion(occurrence) {
  if (env.nodeEnv === "test") return;

  const relationship = await CareRelationship.findById(
    occurrence.relationshipId,
  ).select("primaryUserId");
  if (!relationship) return;

  const caregiver = await User.findById(relationship.primaryUserId).select(
    "status profile.fullName profile.emailNormalized",
  );
  if (!caregiver || caregiver.status !== "active") return;

  const secondary = await User.findById(occurrence.assignedToUserId).select(
    "profile.fullName",
  );
  const title = occurrence.snapshot?.title || "a task";
  const secondaryName = secondary?.profile?.fullName || "Your care receiver";
  const completedAt = new Date(
    occurrence.completion?.completedAt || occurrence.dueAt,
  );
  const late = occurrence.completion?.timing === "late";
  const timingText = late ? "late" : "on time";

  try {
    await Notification.create({
      recipientUserId: caregiver._id,
      actorUserId: occurrence.assignedToUserId,
      relationshipId: occurrence.relationshipId,
      kind: "task_completed",
      title: `${secondaryName} completed "${title}"`,
      safePreview: `${secondaryName} marked "${title}" as completed ${timingText}.`,
      relatedEntity: { type: "task_occurrence", id: occurrence._id },
      scheduledFor: completedAt,
      deliveries: [
        {
          channel: "in_app",
          status: "delivered",
          attemptCount: 0,
          lastAttemptAt: completedAt,
        },
      ],
      dedupeKey: `task_completed:${occurrence._id}`,
    });
  } catch (error) {
    if (error?.code !== 11000) {
      console.error(
        `Completion in-app notification failed: ${error?.message || error}`,
      );
    }
  }

  if (!env.smtpHost || !caregiver.profile?.emailNormalized) return;

  const caregiverName = caregiver.profile?.fullName?.split(" ")[0] || "there";
  const dateLine = completedAt.toLocaleDateString(undefined, {
    weekday: "short",
    day: "numeric",
    month: "short",
  });
  const timeLine = completedAt.toLocaleTimeString(undefined, {
    hour: "numeric",
    minute: "2-digit",
  });

  try {
    await sendEmail({
      email: caregiver.profile.emailNormalized,
      subject: `Careminder: ${secondaryName} completed "${title}"`,
      text:
        `Hi ${caregiverName},\n\n` +
        `${secondaryName} marked "${title}" as completed on ${dateLine} at ${timeLine} ` +
        `(${timingText}).\n\n` +
        `Open the app to see the completion photo and note.\n\n— Careminder`,
    });
  } catch (error) {
    console.error(`Completion email failed: ${error?.message || error}`);
  }
}

/**
 * Records a real completion.
 *
 * Guarded by a conditional update so two taps, or a replayed offline mutation,
 * cannot produce two completion records. `timing` is derived server-side from
 * the stored dueAt rather than trusting the client clock.
 */
async function completeOccurrence(occurrenceId, input, actor, context) {
  const occurrence = await TaskOccurrence.findById(occurrenceId);
  if (!occurrence) accessControl.denyAsNotFound();

  // Only the person the task was assigned to may complete it.
  if (String(occurrence.assignedToUserId) !== String(actor.userId)) {
    accessControl.denyAsNotFound();
  }

  if (occurrence.state === "cancelled") {
    throw new ApiError(
      409,
      "OCCURRENCE_CANCELLED",
      "This task is no longer active.",
    );
  }

  // Idempotent replay: the same client mutation returns the original result.
  if (
    input.clientMutationId &&
    occurrence.completion?.clientMutationId === input.clientMutationId
  ) {
    return { occurrence: toOccurrenceView(occurrence), replayed: true };
  }

  if (occurrence.completion?.outcome) {
    throw new ApiError(
      409,
      "ALREADY_COMPLETED",
      "This task was already recorded. Refresh to see the latest status.",
    );
  }

  const task = await Task.findById(occurrence.taskId).select(
    "requireCompletionImage",
  );
  if (
    task?.requireCompletionImage &&
    input.outcome === "completed" &&
    !input.imageAssetId
  ) {
    throw new ApiError(
      400,
      "COMPLETION_IMAGE_REQUIRED",
      "This task needs a photo before it can be marked done.",
      { imageAssetId: "Add a photo to finish this task." },
    );
  }

  const now = new Date();
  const timing =
    now.getTime() <= occurrence.dueAt.getTime() ? "on_time" : "late";

  const updated = await TaskOccurrence.findOneAndUpdate(
    { _id: occurrence._id, "completion.outcome": { $exists: false } },
    {
      $set: {
        state: input.outcome === "completed" ? "completed" : "unable",
        snoozedUntil: undefined,
        completion: {
          outcome: input.outcome,
          completedAt: now,
          clientRecordedAt: input.clientRecordedAt,
          serverReceivedAt: now,
          timing,
          note: input.note,
          imageAssetId: input.imageAssetId,
          clientMutationId: input.clientMutationId,
          sourceDeviceId: input.sourceDeviceId,
        },
      },
    },
    { new: true },
  );

  if (!updated) {
    throw new ApiError(
      409,
      "ALREADY_COMPLETED",
      "This task was already recorded. Refresh to see the latest status.",
    );
  }

  // Completion photos are uploaded before the task is saved, so the asset has
  // no relationship yet. Link it here so the caregiver (who is not the owner)
  // can read it under their viewCompletionImages grant.
  if (input.imageAssetId) {
    await MediaAsset.updateOne(
      {
        _id: input.imageAssetId,
        ownerUserId: updated.assignedToUserId,
        relationshipId: { $exists: false },
      },
      { $set: { relationshipId: updated.relationshipId } },
    );
  }

  await auditService.record({
    actorUserId: actor.userId,
    actorRole: actor.role,
    action: "task_occurrence.complete",
    targetType: "task_occurrence",
    targetId: updated._id,
    result: "success",
    requestId: context.requestId,
    ip: context.ip,
    metadata: { outcome: input.outcome, timing },
  });

  if (input.outcome === "completed") {
    notifyCaregiverOfCompletion(updated).catch((error) => {
      console.error(`Completion notification failed: ${error?.message || error}`);
    });
  }

  return { occurrence: toOccurrenceView(updated), replayed: false };
}

/**
 * Snoozing pushes the reminder, never the accountability: state stays
 * "scheduled" and dueAt is untouched, so a snoozed task can still become
 * missed and still raises a caregiver alert.
 */
async function snoozeOccurrence(occurrenceId, minutes, actor, context) {
  const occurrence = await TaskOccurrence.findById(occurrenceId);
  if (!occurrence) accessControl.denyAsNotFound();
  if (String(occurrence.assignedToUserId) !== String(actor.userId)) {
    accessControl.denyAsNotFound();
  }

  if (occurrence.completion?.outcome) {
    throw new ApiError(
      409,
      "ALREADY_COMPLETED",
      "This task was already recorded.",
    );
  }

  const task = await Task.findById(occurrence.taskId).select("reminderPolicy");
  const snoozePolicy = task?.reminderPolicy?.snooze || {};

  if (snoozePolicy.enabled === false) {
    throw new ApiError(
      409,
      "SNOOZE_NOT_ALLOWED",
      "This task cannot be snoozed.",
    );
  }

  const maxCount = snoozePolicy.maxCount ?? 3;
  if (occurrence.snoozeCount >= maxCount) {
    throw new ApiError(
      409,
      "SNOOZE_LIMIT_REACHED",
      "You have snoozed this task the maximum number of times.",
    );
  }

  occurrence.snoozedUntil = new Date(Date.now() + minutes * 60 * 1000);
  occurrence.snoozeCount += 1;
  await occurrence.save();

  await auditService.record({
    actorUserId: actor.userId,
    actorRole: actor.role,
    action: "task_occurrence.snooze",
    targetType: "task_occurrence",
    targetId: occurrence._id,
    result: "success",
    requestId: context.requestId,
    ip: context.ip,
    metadata: { minutes, snoozeCount: occurrence.snoozeCount },
  });

  return { occurrence: toOccurrenceView(occurrence) };
}

async function updateTaskState(taskId, state, actor, context) {
  const task = await Task.findById(taskId);
  if (!task) accessControl.denyAsNotFound();

  await accessControl.requireRelationshipWithSecondary(
    task.assignedToUserId,
    actor,
    {
      permission: "manageTasks",
    },
  );

  task.state = state;
  if (state === "archived") task.archivedAt = new Date();
  await task.save();

  if (state === "paused" || state === "archived") {
    // Future scheduled occurrences stop; past and completed ones are kept so
    // history and reports stay accurate.
    await TaskOccurrence.updateMany(
      {
        taskId: task._id,
        state: "scheduled",
        scheduledStartAt: { $gt: new Date() },
      },
      { $set: { state: "cancelled" } },
    );
  } else if (state === "active") {
    await materialiseOccurrences(task);
  }

  await auditService.record({
    actorUserId: actor.userId,
    actorRole: actor.role,
    action: `task.${state}`,
    targetType: "task",
    targetId: task._id,
    result: "success",
    requestId: context.requestId,
    ip: context.ip,
  });

  return { task: toTaskView(task) };
}

/**
 * Deletes a task the caregiver no longer wants.
 *
 * Past records are evidence for the report screens, so a task that has any
 * completed ("completed" or "unable") occurrence cannot be destroyed without
 * falsifying history. Such a task is archived instead: it stops recurring, its
 * future instances are cancelled, and the records remain. A task with no
 * completed history — a mistake, or something never used — is removed outright,
 * along with its instances and any attached voice recording.
 */
async function deleteTask(taskId, actor, context) {
  const task = await Task.findById(taskId);
  if (!task) accessControl.denyAsNotFound();

  await accessControl.requireRelationshipWithSecondary(
    task.assignedToUserId,
    actor,
    { permission: "manageTasks" },
  );

  const hasHistory = await TaskOccurrence.exists({
    taskId: task._id,
    state: { $in: ["completed", "unable"] },
  });

  if (hasHistory) {
    task.state = "archived";
    task.archivedAt = new Date();
    await task.save();
    await TaskOccurrence.updateMany(
      {
        taskId: task._id,
        state: "scheduled",
        scheduledStartAt: { $gt: new Date() },
      },
      { $set: { state: "cancelled" } },
    );

    await auditService.record({
      actorUserId: actor.userId,
      actorRole: actor.role,
      action: "task.delete.archived",
      targetType: "task",
      targetId: task._id,
      result: "success",
      requestId: context.requestId,
      ip: context.ip,
      metadata: { preservedHistory: true },
    });

    return { taskId: String(task._id), deleted: false, archived: true };
  }

  const voiceAssetId = task.reminderPolicy?.presentation?.voiceAssetId;
  if (voiceAssetId) {
    await mediaService.deleteFile(voiceAssetId, actor, context).catch(() => {});
  }

  const removedOccurrences = await TaskOccurrence.deleteMany({ taskId: task._id });
  await Task.deleteOne({ _id: task._id });

  await auditService.record({
    actorUserId: actor.userId,
    actorRole: actor.role,
    action: "task.delete",
    targetType: "task",
    targetId: taskId,
    result: "success",
    requestId: context.requestId,
    ip: context.ip,
    metadata: {
      removedOccurrences: removedOccurrences.deletedCount || 0,
      removedVoice: Boolean(voiceAssetId),
    },
  });

  return { taskId: String(task._id), deleted: true, archived: false };
}

module.exports = {
  createTask,
  listTasks,
  getTask,
  updateTask,
  deleteTask,
  listOccurrences,
  completeOccurrence,
  snoozeOccurrence,
  updateTaskState,
  materialiseOccurrences,
  toTaskView,
  toOccurrenceView,
  MATERIALISATION_HORIZON_DAYS,
};
