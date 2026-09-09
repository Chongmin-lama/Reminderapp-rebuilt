const TaskOccurrence = require("../models/task-occurrence.model");
const CheckIn = require("../models/check-in.model");
const CheckInSchedule = require("../models/check-in-schedule.model");
const CareRelationship = require("../models/care-relationship.model");
const ActivityAlert = require("../models/activity-alert.model");
const User = require("../models/user.model");
const accessControl = require("./access-control.service");
const recurrence = require("./recurrence.service");

/**
 * Caregiver dashboard.
 *
 * Every number here is computed from stored records. The screen this replaces
 * displayed a hardcoded `stats` array, which meant the caregiver's primary
 * decision-making surface was fiction.
 *
 * Counts are produced by a single grouped aggregation per person rather than
 * one query per status, so adding a status later does not add a round trip.
 */

/* -------------------------------- pure math ------------------------------- */

/**
 * Turns raw status counts into the figures the dashboard shows.
 * Separated from the database so the arithmetic is directly testable.
 */
function summariseOccurrences(counts = {}) {
  const completed = counts.completed || 0;
  const unable = counts.unable || 0;
  const missed = counts.missed || 0;
  const scheduled = counts.scheduled || 0;
  const cancelled = counts.cancelled || 0;

  // Cancelled occurrences are excluded: a task the caregiver withdrew is not a
  // failure by the person being supported, and counting it would unfairly
  // depress their completion rate.
  const accountable = completed + unable + missed + scheduled;
  const resolved = completed + unable + missed;

  return {
    total: accountable,
    completed,
    unableToComplete: unable,
    missed,
    pending: scheduled,
    cancelled,
    // Completion rate is over RESOLVED occurrences only, so a morning check at
    // 9am does not report 20% merely because the day has not happened yet.
    completionRate: resolved ? Number((completed / resolved).toFixed(3)) : null,
    resolvedCount: resolved,
  };
}

/** Splits due-now from later, for the "needs attention" grouping. */
function partitionByUrgency(occurrences, now = new Date()) {
  const overdue = [];
  const dueSoon = [];
  const later = [];

  for (const occurrence of occurrences) {
    if (occurrence.state !== "scheduled") continue;

    const dueAt = new Date(occurrence.dueAt).getTime();
    const minutesUntilDue = (dueAt - now.getTime()) / 60000;

    if (minutesUntilDue < 0) overdue.push(occurrence);
    else if (minutesUntilDue <= 60) dueSoon.push(occurrence);
    else later.push(occurrence);
  }

  return { overdue, dueSoon, later };
}

/* ------------------------------- aggregation ------------------------------ */

async function countOccurrencesByState(
  assignedToUserId,
  { fromLocalDate, toLocalDate },
) {
  const rows = await TaskOccurrence.aggregate([
    {
      $match: {
        assignedToUserId,
        localDate: { $gte: fromLocalDate, $lte: toLocalDate },
      },
    },
    { $group: { _id: "$state", count: { $sum: 1 } } },
  ]);

  return Object.fromEntries(rows.map((row) => [row._id, row.count]));
}

/**
 * One care receiver's status card: today's task figures, check-in state,
 * streak, and anything needing attention.
 */
async function buildPersonSummary(
  relationship,
  secondaryUser,
  { now = new Date() } = {},
) {
  const schedule = await CheckInSchedule.findOne({
    secondaryUserId: relationship.secondaryUserId,
    enabled: true,
  });

  const timezone =
    schedule?.timezone || secondaryUser?.profile?.timezone || "UTC";
  const today = recurrence.currentLocalDate(timezone, now);
  const permissions = relationship.permissions || {};

  const summary = {
    relationshipId: String(relationship._id),
    secondaryUser: {
      id: String(relationship.secondaryUserId),
      fullName: secondaryUser?.profile?.fullName,
      timezone,
      status: secondaryUser?.status,
    },
    relationshipLabel: relationship.relationshipLabel,
    connectionStatus: relationship.status,
    localDate: today,
  };

  // Each section is gated on the permission the supported person granted, and
  // says so explicitly rather than silently showing zeros.
  if (permissions.viewTaskStatus === false) {
    summary.tasks = { withheld: true };
  } else {
    const counts = await countOccurrencesByState(relationship.secondaryUserId, {
      fromLocalDate: today,
      toLocalDate: today,
    });

    const todaysOccurrences = await TaskOccurrence.find({
      assignedToUserId: relationship.secondaryUserId,
      localDate: today,
    })
      .sort({ scheduledStartAt: 1 })
      .select("state dueAt scheduledStartAt snapshot completion");

    const urgency = partitionByUrgency(todaysOccurrences, now);

    summary.tasks = {
      ...summariseOccurrences(counts),
      overdueNow: urgency.overdue.length,
      dueWithinHour: urgency.dueSoon.length,
      nextDueAt:
        urgency.dueSoon[0]?.scheduledStartAt ||
        urgency.later[0]?.scheduledStartAt,
    };
  }

  if (permissions.viewCheckInSummary === false) {
    summary.checkIn = { withheld: true };
  } else {
    const windowStart = recurrence.addLocalDays(today, -29);
    const recent = await CheckIn.find({
      secondaryUserId: relationship.secondaryUserId,
      localDate: { $gte: windowStart, $lte: today },
    })
      .sort({ localDate: -1 })
      .select("localDate state submittedAt dueAt");

    const byDate = new Map(recent.map((item) => [item.localDate, item]));
    const todayRecord = byDate.get(today);
    const lastSubmitted = recent.find((item) => item.state === "submitted");

    let streak = 0;
    let cursor =
      todayRecord?.state === "submitted"
        ? today
        : recurrence.addLocalDays(today, -1);
    while (streak < 365 && byDate.get(cursor)?.state === "submitted") {
      streak += 1;
      cursor = recurrence.addLocalDays(cursor, -1);
    }

    summary.checkIn = {
      todayState: todayRecord?.state || "not_scheduled",
      submittedAt: todayRecord?.submittedAt,
      dueAt: todayRecord?.dueAt,
      lastCheckInAt: lastSubmitted?.submittedAt,
      lastCheckInLocalDate: lastSubmitted?.localDate,
      currentStreakDays: streak,
      missedInLast30Days: recent.filter((item) => item.state === "missed")
        .length,
      scheduledTimeMinute: schedule?.timeMinute,
    };
  }

  const openAlerts = await ActivityAlert.find({
    relationshipId: relationship._id,
    status: "open",
  })
    .sort({ createdAt: -1 })
    .limit(5)
    .select("rule summary disclaimer evidence createdAt");

  summary.activityAlerts = openAlerts.map((alert) => ({
    id: String(alert._id),
    rule: alert.rule,
    summary: alert.summary,
    disclaimer: alert.disclaimer,
    evidence: alert.evidence,
    createdAt: alert.createdAt,
  }));

  summary.needsAttention =
    (summary.tasks?.overdueNow || 0) > 0 ||
    summary.checkIn?.todayState === "missed" ||
    summary.activityAlerts.length > 0;

  return summary;
}

/** The caregiver's whole dashboard: one card per connected care receiver. */
async function getCaregiverDashboard(actor, { now = new Date() } = {}) {
  const relationships = await CareRelationship.find({
    primaryUserId: actor.userId,
    status: "active",
  }).sort({ createdAt: 1 });

  if (!relationships.length) {
    return { people: [], totals: emptyTotals(), hasConnections: false };
  }

  const users = await User.find({
    _id: { $in: relationships.map((item) => item.secondaryUserId) },
  }).select("status profile.fullName profile.timezone");

  const usersById = new Map(users.map((user) => [String(user._id), user]));

  const people = [];
  for (const relationship of relationships) {
    people.push(
      await buildPersonSummary(
        relationship,
        usersById.get(String(relationship.secondaryUserId)),
        { now },
      ),
    );
  }

  return { people, totals: rollUpTotals(people), hasConnections: true };
}

function emptyTotals() {
  return {
    peopleSupported: 0,
    tasksToday: 0,
    completedToday: 0,
    pendingToday: 0,
    missedToday: 0,
    overdueNow: 0,
    completionRate: null,
    checkedInToday: 0,
    awaitingCheckIn: 0,
    missedCheckInToday: 0,
    openActivityAlerts: 0,
    peopleNeedingAttention: 0,
  };
}

/** Aggregate figures across everyone the caregiver supports. */
function rollUpTotals(people) {
  const totals = emptyTotals();
  totals.peopleSupported = people.length;

  let completed = 0;
  let resolved = 0;

  for (const person of people) {
    if (person.tasks && !person.tasks.withheld) {
      totals.tasksToday += person.tasks.total;
      totals.completedToday += person.tasks.completed;
      totals.pendingToday += person.tasks.pending;
      totals.missedToday += person.tasks.missed;
      totals.overdueNow += person.tasks.overdueNow || 0;
      completed += person.tasks.completed;
      resolved += person.tasks.resolvedCount;
    }

    if (person.checkIn && !person.checkIn.withheld) {
      if (person.checkIn.todayState === "submitted") totals.checkedInToday += 1;
      else if (person.checkIn.todayState === "missed")
        totals.missedCheckInToday += 1;
      else if (person.checkIn.todayState === "scheduled")
        totals.awaitingCheckIn += 1;
    }

    totals.openActivityAlerts += person.activityAlerts?.length || 0;
    if (person.needsAttention) totals.peopleNeedingAttention += 1;
  }

  totals.completionRate = resolved
    ? Number((completed / resolved).toFixed(3))
    : null;
  return totals;
}

/**
 * The Secondary user's own home screen. Deliberately much smaller than the
 * caregiver view: the report's usability requirement is that this interface
 * carries minimal cognitive load, so it answers "what do I do next" and not
 * "how am I performing".
 */
async function getSecondaryHome(actor, { now = new Date() } = {}) {
  const schedule = await CheckInSchedule.findOne({
    secondaryUserId: actor.userId,
    enabled: true,
  });
  const user = await User.findById(actor.userId).select(
    "profile.fullName profile.timezone",
  );
  const timezone = schedule?.timezone || user?.profile?.timezone || "UTC";
  const today = recurrence.currentLocalDate(timezone, now);

  const occurrences = await TaskOccurrence.find({
    assignedToUserId: actor.userId,
    localDate: today,
  })
    .sort({ scheduledStartAt: 1 })
    .select("state dueAt scheduledStartAt snapshot completion snoozedUntil");

  const checkIn = await CheckIn.findOne({
    secondaryUserId: actor.userId,
    localDate: today,
  });
  const recentCheckIns = await CheckIn.find({
    secondaryUserId: actor.userId,
    localDate: { $lte: today },
  })
    .sort({ localDate: -1 })
    .limit(365)
    .select("localDate state");
  const submittedDates = new Set(
    recentCheckIns
      .filter((item) => item.state === "submitted")
      .map((item) => item.localDate),
  );
  let currentStreakDays = 0;
  let streakDate =
    checkIn?.state === "submitted" ? today : recurrence.addLocalDays(today, -1);
  while (currentStreakDays < 365 && submittedDates.has(streakDate)) {
    currentStreakDays += 1;
    streakDate = recurrence.addLocalDays(streakDate, -1);
  }

  const remaining = occurrences.filter((item) => item.state === "scheduled");
  const done = occurrences.filter((item) => item.state === "completed").length;
  const missed = occurrences.filter((item) => item.state === "missed").length;

  return {
    fullName: user?.profile?.fullName,
    localDate: today,
    timezone,
    tasks: {
      total: occurrences.length,
      completed: done,
      remaining: remaining.length,
      missed,
      nextUp: remaining[0]
        ? {
            id: String(remaining[0]._id),
            title: remaining[0].snapshot?.title,
            category: remaining[0].snapshot?.category,
            dueAt: remaining[0].dueAt,
          }
        : null,
      topTasks: remaining.slice(0, 3).map((item) => ({
        id: String(item._id),
        title: item.snapshot?.title,
        category: item.snapshot?.category,
        scheduledStartAt: item.scheduledStartAt,
        dueAt: item.dueAt,
        snoozedUntil: item.snoozedUntil,
      })),
    },
    checkIn: {
      done: checkIn?.state === "submitted",
      state: checkIn?.state || "not_scheduled",
      dueAt: checkIn?.dueAt,
      currentStreakDays,
    },
  };
}

module.exports = {
  getCaregiverDashboard,
  getSecondaryHome,
  buildPersonSummary,
  summariseOccurrences,
  partitionByUrgency,
  rollUpTotals,
  emptyTotals,
};
