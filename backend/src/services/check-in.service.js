const CheckIn = require("../models/check-in.model");
const CheckInSchedule = require("../models/check-in-schedule.model");
const CareRelationship = require("../models/care-relationship.model");
const ApiError = require("../utils/api-error");
const auditService = require("./audit.service");
const accessControl = require("./access-control.service");
const recurrence = require("./recurrence.service");

/**
 * Daily check-in.
 *
 * The Investigation Report's design constraint is that this must take roughly
 * 30 seconds: five single-tap answers plus an optional short note. Everything
 * here is built around that -- one row per person per local day, enforced by a
 * unique index, with editing rather than duplication.
 *
 * PRIVACY: `reflection.visibility` is chosen by the person writing it. A
 * private reflection is stripped on every caregiver and admin read path; see
 * accessControl.canReadReflection.
 */

/**
 * Ensures the row for a given local date exists, so "missed" is a state change
 * on a real record rather than an inference from absence. Idempotent via the
 * unique (secondaryUserId, localDate) index.
 */
async function ensureCheckInRow(schedule, localDate) {
  const scheduledFor = recurrence.localTimeToUtc(
    localDate,
    schedule.timeMinute,
    schedule.timezone
  );
  const dueAt = new Date(scheduledFor.getTime() + schedule.missedAfterMinutes * 60 * 1000);

  await CheckIn.updateOne(
    { secondaryUserId: schedule.secondaryUserId, localDate },
    {
      $setOnInsert: {
        secondaryUserId: schedule.secondaryUserId,
        scheduleId: schedule._id,
        scheduleRevision: schedule.revision,
        localDate,
        timezone: schedule.timezone,
        scheduledFor,
        dueAt,
        state: "scheduled",
        createdAt: new Date(),
        updatedAt: new Date(),
      },
    },
    { upsert: true, timestamps: false }
  );

  return CheckIn.findOne({ secondaryUserId: schedule.secondaryUserId, localDate });
}

async function getActiveSchedule(secondaryUserId) {
  const schedule = await CheckInSchedule.findOne({ secondaryUserId, enabled: true });
  if (!schedule) {
    throw new ApiError(
      409,
      "CHECK_IN_NOT_CONFIGURED",
      "A daily check-in time has not been set up yet."
    );
  }
  return schedule;
}

function toCheckInView(checkIn, { includeReflection }) {
  const reflection = checkIn.reflection || {};
  const hasReflection = Boolean(reflection.text);

  return {
    id: String(checkIn._id),
    localDate: checkIn.localDate,
    timezone: checkIn.timezone,
    scheduledFor: checkIn.scheduledFor,
    dueAt: checkIn.dueAt,
    state: checkIn.state,
    answers: checkIn.answers,
    submittedAt: checkIn.submittedAt,
    reflection: hasReflection
      ? {
          visibility: reflection.visibility,
          // Withheld rather than omitted, so a caregiver can see that a note
          // exists and was kept private without seeing its content.
          text: includeReflection ? reflection.text : undefined,
          withheld: !includeReflection,
        }
      : undefined,
  };
}

/**
 * Submits or edits today's check-in.
 *
 * The unique index makes duplicate submission impossible; an existing row for
 * the same day is UPDATED instead, which is the behaviour the report asks for
 * ("prevent duplicate daily check-ins unless the system supports editing").
 */
async function submitCheckIn(input, actor, context) {
  const schedule = await getActiveSchedule(actor.userId);
  const localDate = input.localDate || recurrence.currentLocalDate(schedule.timezone);

  // Only today or yesterday may be submitted: back-filling arbitrary history
  // would make the missed-check-in record meaningless.
  const today = recurrence.currentLocalDate(schedule.timezone);
  const yesterday = recurrence.addLocalDays(today, -1);
  if (localDate !== today && localDate !== yesterday) {
    throw new ApiError(
      400,
      "CHECK_IN_DATE_OUT_OF_RANGE",
      "You can only check in for today or yesterday.",
      { localDate: "Choose today or yesterday." }
    );
  }

  const existing = await ensureCheckInRow(schedule, localDate);

  // Idempotent replay of the same offline mutation.
  if (input.clientMutationId && existing.clientMutationId === input.clientMutationId) {
    return { checkIn: toCheckInView(existing, { includeReflection: true }), replayed: true };
  }

  const wasAlreadySubmitted = existing.state === "submitted";
  const now = new Date();

  existing.answers = input.answers;
  existing.state = "submitted";
  existing.submittedAt = existing.submittedAt || now;
  existing.serverReceivedAt = now;
  existing.clientRecordedAt = input.clientRecordedAt;
  existing.clientMutationId = input.clientMutationId;
  existing.sourceDeviceId = input.sourceDeviceId;

  if (input.reflection !== undefined) {
    if (!input.reflection.text) {
      existing.reflection = { visibility: "private", sharedWithRelationshipIds: [] };
    } else {
      // When a reflection is shared, it is shared with the specific active
      // relationships at the time of writing -- not with anyone who connects
      // later.
      const sharedWith =
        input.reflection.visibility === "shared"
          ? (
              await CareRelationship.find({
                secondaryUserId: actor.userId,
                status: "active",
              }).select("_id")
            ).map((item) => item._id)
          : [];

      existing.reflection = {
        text: input.reflection.text,
        visibility: input.reflection.visibility,
        sharedWithRelationshipIds: sharedWith,
      };
    }
  }

  await existing.save();

  await auditService.record({
    actorUserId: actor.userId,
    actorRole: actor.role,
    action: wasAlreadySubmitted ? "check_in.edit" : "check_in.submit",
    targetType: "check_in",
    targetId: existing._id,
    result: "success",
    requestId: context.requestId,
    ip: context.ip,
    // The reflection text itself is never written to the audit log.
    metadata: {
      localDate,
      hasReflection: Boolean(existing.reflection?.text),
      reflectionVisibility: existing.reflection?.visibility,
    },
  });

  return {
    checkIn: toCheckInView(existing, { includeReflection: true }),
    edited: wasAlreadySubmitted,
    replayed: false,
  };
}

/** Today's check-in for the signed-in Secondary user, creating the row if due. */
async function getToday(actor) {
  const schedule = await getActiveSchedule(actor.userId);
  const localDate = recurrence.currentLocalDate(schedule.timezone);
  const checkIn = await ensureCheckInRow(schedule, localDate);

  return {
    checkIn: toCheckInView(checkIn, { includeReflection: true }),
    schedule: {
      timeMinute: schedule.timeMinute,
      timezone: schedule.timezone,
      missedAfterMinutes: schedule.missedAfterMinutes,
    },
  };
}

/**
 * Check-in history for one person, readable by them or by a caregiver holding
 * the viewCheckInSummary permission.
 */
async function listCheckIns(filters, actor) {
  const secondaryUserId = filters.secondaryUserId || actor.userId;

  const { relationship } = await accessControl.requireRelationshipWithSecondary(
    secondaryUserId,
    actor,
    { permission: "viewCheckInSummary" }
  );

  const query = { secondaryUserId };
  if (filters.fromLocalDate || filters.toLocalDate) {
    query.localDate = {};
    if (filters.fromLocalDate) query.localDate.$gte = filters.fromLocalDate;
    if (filters.toLocalDate) query.localDate.$lte = filters.toLocalDate;
  }
  if (filters.state) query.state = filters.state;

  const [checkIns, total] = await Promise.all([
    CheckIn.find(query)
      .sort({ localDate: -1 })
      .skip(filters.offset || 0)
      .limit(filters.limit || 30),
    CheckIn.countDocuments(query),
  ]);

  return {
    checkIns: checkIns.map((checkIn) =>
      toCheckInView(checkIn, {
        includeReflection: accessControl.canReadReflection(checkIn, actor, relationship),
      })
    ),
    total,
  };
}

/**
 * Check-in status summary for the caregiver dashboard: today's state, the last
 * submission, the current streak and recent misses.
 */
async function getStatusSummary(secondaryUserId, actor) {
  await accessControl.requireRelationshipWithSecondary(secondaryUserId, actor, {
    permission: "viewCheckInSummary",
  });

  const schedule = await CheckInSchedule.findOne({ secondaryUserId, enabled: true });
  const timezone = schedule?.timezone || "UTC";
  const today = recurrence.currentLocalDate(timezone);
  const windowStart = recurrence.addLocalDays(today, -29);

  const recent = await CheckIn.find({
    secondaryUserId,
    localDate: { $gte: windowStart, $lte: today },
  })
    .sort({ localDate: -1 })
    .select("localDate state submittedAt answers");

  const byDate = new Map(recent.map((item) => [item.localDate, item]));
  const todayRecord = byDate.get(today);

  const lastSubmitted = recent.find((item) => item.state === "submitted");

  // Streak counts consecutive submitted days ending today or yesterday, so a
  // streak is not broken merely because today's check-in is not due yet.
  let streak = 0;
  let cursor = byDate.get(today)?.state === "submitted" ? today : recurrence.addLocalDays(today, -1);
  while (streak < 365) {
    const record = byDate.get(cursor);
    if (record?.state !== "submitted") break;
    streak += 1;
    cursor = recurrence.addLocalDays(cursor, -1);
  }

  const missedCount = recent.filter((item) => item.state === "missed").length;

  return {
    secondaryUserId: String(secondaryUserId),
    timezone,
    today: {
      localDate: today,
      state: todayRecord?.state || "not_scheduled",
      submittedAt: todayRecord?.submittedAt,
      dueAt: todayRecord?.dueAt,
    },
    lastCheckInAt: lastSubmitted?.submittedAt,
    lastCheckInLocalDate: lastSubmitted?.localDate,
    currentStreakDays: streak,
    missedInLast30Days: missedCount,
    scheduledTimeMinute: schedule?.timeMinute,
  };
}

/** Updates the caregiver-configurable check-in window. */
async function updateSchedule(secondaryUserId, input, actor, context) {
  const { relationship } = await accessControl.requireRelationshipWithSecondary(
    secondaryUserId,
    actor,
    { permission: "manageTasks" }
  );

  const schedule = await CheckInSchedule.findOne({ secondaryUserId, enabled: true });
  if (!schedule) accessControl.denyAsNotFound();

  if (input.timeMinute !== undefined) schedule.timeMinute = input.timeMinute;
  if (input.reminderLeadMinutes !== undefined) {
    schedule.reminderLeadMinutes = input.reminderLeadMinutes;
  }
  if (input.missedAfterMinutes !== undefined) {
    schedule.missedAfterMinutes = input.missedAfterMinutes;
  }
  if (input.missedAlertEnabled !== undefined) {
    schedule.missedAlertEnabled = input.missedAlertEnabled;
  }
  if (relationship) schedule.managedByRelationshipId = relationship._id;

  schedule.revision += 1;
  await schedule.save();

  await auditService.record({
    actorUserId: actor.userId,
    actorRole: actor.role,
    action: "check_in_schedule.update",
    targetType: "check_in",
    targetId: schedule._id,
    result: "success",
    requestId: context.requestId,
    ip: context.ip,
  });

  return {
    schedule: {
      id: String(schedule._id),
      timeMinute: schedule.timeMinute,
      timezone: schedule.timezone,
      reminderLeadMinutes: schedule.reminderLeadMinutes,
      missedAfterMinutes: schedule.missedAfterMinutes,
      missedAlertEnabled: schedule.missedAlertEnabled,
    },
  };
}

module.exports = {
  submitCheckIn,
  getToday,
  listCheckIns,
  getStatusSummary,
  updateSchedule,
  ensureCheckInRow,
  toCheckInView,
};
