const TaskOccurrence = require("../models/task-occurrence.model");
const CheckIn = require("../models/check-in.model");
const ActivityAlert = require("../models/activity-alert.model");
const User = require("../models/user.model");
const CheckInSchedule = require("../models/check-in-schedule.model");
const ApiError = require("../utils/api-error");
const accessControl = require("./access-control.service");
const auditService = require("./audit.service");
const recurrence = require("./recurrence.service");
const math = require("./report-math");

/**
 * Daily, weekly and monthly reports.
 *
 * Every figure comes from stored records. The report screens this replaces
 * rendered a hardcoded `days` array, so the caregiver was reading fiction.
 *
 * PRIVACY: a report is a caregiver-facing document, so private reflections are
 * never included regardless of who requests it. Shared reflections are included
 * only for the specific relationship they were shared with.
 */

const MEDICAL_DISCLAIMER =
  "This report is a record of app activity only. It is not a medical " +
  "assessment, diagnosis, or clinical advice.";

const MAX_RANGE_DAYS = 366;

/** Every local date between two bounds, inclusive. */
function enumerateDates(fromLocalDate, toLocalDate) {
  const dates = [];
  let cursor = fromLocalDate;
  let guard = 0;

  while (cursor <= toLocalDate && guard < MAX_RANGE_DAYS) {
    dates.push(cursor);
    cursor = recurrence.addLocalDays(cursor, 1);
    guard += 1;
  }

  return dates;
}

/**
 * Resolves a period keyword into a concrete local date range.
 * `daily` is a single day; weekly and monthly end on the requested date so a
 * report can be run mid-period without producing empty future rows.
 */
function resolvePeriod({ period, localDate, fromLocalDate, toLocalDate }, timezone, now = new Date()) {
  const anchor = localDate || toLocalDate || recurrence.currentLocalDate(timezone, now);

  if (period === "custom") {
    if (!fromLocalDate || !toLocalDate) {
      throw new ApiError(400, "VALIDATION_ERROR", "Some fields are invalid.", {
        fromLocalDate: "A custom report needs a start and end date.",
      });
    }
    if (fromLocalDate > toLocalDate) {
      throw new ApiError(400, "VALIDATION_ERROR", "Some fields are invalid.", {
        fromLocalDate: "The start date must be before the end date.",
      });
    }
    if (recurrence.daysBetween(fromLocalDate, toLocalDate) >= MAX_RANGE_DAYS) {
      throw new ApiError(400, "RANGE_TOO_LARGE", "Choose a range of one year or less.");
    }
    return { from: fromLocalDate, to: toLocalDate };
  }

  const spans = { daily: 0, weekly: 6, monthly: 29 };
  const span = spans[period];
  if (span === undefined) {
    throw new ApiError(400, "VALIDATION_ERROR", "Some fields are invalid.", {
      period: "Choose daily, weekly, monthly or custom.",
    });
  }

  return { from: recurrence.addLocalDays(anchor, -span), to: anchor };
}

/**
 * Builds the report. Returns a plain object that the PDF and CSV exporters both
 * render, so the three formats can never disagree about the numbers.
 */
async function buildReport(input, actor, context = {}) {
  const secondaryUserId = input.secondaryUserId || actor.userId;

  const { relationship } = await accessControl.requireRelationshipWithSecondary(
    secondaryUserId,
    actor,
    { permission: "viewTaskStatus" }
  );

  const [secondaryUser, schedule] = await Promise.all([
    User.findById(secondaryUserId).select("profile.fullName profile.timezone"),
    CheckInSchedule.findOne({ secondaryUserId, enabled: true }),
  ]);

  if (!secondaryUser) accessControl.denyAsNotFound();

  const timezone = schedule?.timezone || secondaryUser.profile?.timezone || "UTC";
  const range = resolvePeriod(input, timezone);
  const localDates = enumerateDates(range.from, range.to);

  const [occurrences, checkIns, alerts] = await Promise.all([
    TaskOccurrence.find({
      assignedToUserId: secondaryUserId,
      localDate: { $gte: range.from, $lte: range.to },
    })
      .sort({ scheduledStartAt: 1 })
      .select("localDate state scheduledStartAt dueAt snapshot completion missedAt"),

    CheckIn.find({
      secondaryUserId,
      localDate: { $gte: range.from, $lte: range.to },
    })
      .sort({ localDate: 1 }),

    ActivityAlert.find({
      secondaryUserId,
      windowEndLocalDate: { $gte: range.from, $lte: range.to },
    })
      .sort({ createdAt: -1 })
      .select("rule summary disclaimer evidence createdAt status"),
  ]);

  const tasks = math.summariseTasks(occurrences);
  const checkInSummary = math.summariseCheckIns(checkIns);

  const permissions = relationship?.permissions || {};
  const canSeeNotes = !relationship || permissions.viewCompletionNotes !== false;

  const report = {
    generatedAt: new Date(),
    disclaimer: MEDICAL_DISCLAIMER,
    period: {
      type: input.period,
      fromLocalDate: range.from,
      toLocalDate: range.to,
      days: localDates.length,
      timezone,
    },
    subject: {
      id: String(secondaryUserId),
      fullName: secondaryUser.profile?.fullName,
    },
    requestedBy: {
      id: String(actor.userId),
      role: actor.role,
    },
    tasks,
    checkIns: {
      ...checkInSummary,
      // Trends are only meaningful over a period; a one-day report omits them.
      trends:
        localDates.length > 1
          ? {
              mood: math.describeDirection(checkInSummary.trend, "mood"),
              sleep: math.describeDirection(checkInSummary.trend, "sleep"),
              stressLevel: math.describeDirection(checkInSummary.trend, "stressLevel"),
              energy: math.describeDirection(checkInSummary.trend, "energy"),
            }
          : null,
    },
    activityAlerts: alerts.map((alert) => ({
      rule: alert.rule,
      summary: alert.summary,
      disclaimer: alert.disclaimer,
      evidence: alert.evidence,
      status: alert.status,
      createdAt: alert.createdAt,
    })),
    dailyBreakdown: math.buildDailyBreakdown(localDates, occurrences, checkIns),
    // Row-level detail for the CSV export.
    records: {
      occurrences: occurrences.map((occurrence) => ({
        localDate: occurrence.localDate,
        title: occurrence.snapshot?.title,
        category: occurrence.snapshot?.category,
        priority: occurrence.snapshot?.priority,
        state: occurrence.state,
        dueAt: occurrence.dueAt,
        completedAt: occurrence.completion?.completedAt,
        timing: occurrence.completion?.timing,
        note: canSeeNotes ? occurrence.completion?.note : undefined,
        noteWithheld: Boolean(occurrence.completion?.note) && !canSeeNotes,
      })),
      checkIns: checkIns.map((checkIn) => ({
        localDate: checkIn.localDate,
        state: checkIn.state,
        submittedAt: checkIn.submittedAt,
        mood: checkIn.answers?.mood,
        energy: checkIn.answers?.energy,
        sleep: checkIn.answers?.sleep,
        stress: checkIn.answers?.stress,
        activities: checkIn.answers?.activities,
        // A reflection is only ever included when its author shared it with
        // THIS caregiver. Private text never enters a report in any format.
        reflection: accessControl.canReadReflection(checkIn, actor, relationship)
          ? checkIn.reflection?.text
          : undefined,
        reflectionWithheld:
          Boolean(checkIn.reflection?.text) &&
          !accessControl.canReadReflection(checkIn, actor, relationship),
      })),
    },
  };

  if (context.requestId) {
    await auditService.record({
      actorUserId: actor.userId,
      actorRole: actor.role,
      action: "report.generate",
      targetType: "user",
      targetId: secondaryUserId,
      result: "success",
      requestId: context.requestId,
      ip: context.ip,
      metadata: {
        period: input.period,
        fromLocalDate: range.from,
        toLocalDate: range.to,
      },
    });
  }

  return report;
}

module.exports = {
  buildReport,
  resolvePeriod,
  enumerateDates,
  MEDICAL_DISCLAIMER,
  MAX_RANGE_DAYS,
};
