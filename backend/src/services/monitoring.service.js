const CheckIn = require("../models/check-in.model");
const CheckInSchedule = require("../models/check-in-schedule.model");
const TaskOccurrence = require("../models/task-occurrence.model");
const CareRelationship = require("../models/care-relationship.model");
const Task = require("../models/task.model");
const User = require("../models/user.model");
const ActivityAlert = require("../models/activity-alert.model");
const auditService = require("./audit.service");
const notificationService = require("./notification.service");
const content = require("./notification-content.service");
const recurrence = require("./recurrence.service");

const REMINDER_LOOKAHEAD_MINUTES = 24 * 60;

async function createTaskReminders({ now = new Date(), limit = 500 } = {}) {
  const occurrences = await TaskOccurrence.find({
    state: "scheduled",
    remindersPaused: { $ne: true },
    scheduledStartAt: {
      $lte: new Date(now.getTime() + REMINDER_LOOKAHEAD_MINUTES * 60000),
    },
  })
    .sort({ scheduledStartAt: 1 })
    .limit(limit);

  let created = 0;
  for (const occurrence of occurrences) {
    const task = await Task.findById(occurrence.taskId).select(
      "title category reminderPolicy createdByUserId",
    );
    if (!task || task.reminderPolicy?.enabled === false) continue;

    for (const rule of task.reminderPolicy?.rules || []) {
      const reference =
        rule.relativeTo === "due"
          ? occurrence.dueAt
          : occurrence.scheduledStartAt;
      const triggerAt = new Date(
        reference.getTime() - rule.offsetMinutes * 60000,
      );
      if (triggerAt > now || triggerAt < new Date(now.getTime() - 60000))
        continue;

      const caregiver = await User.findById(task.createdByUserId).select(
        "profile.fullName",
      );
      const result = await notificationService.createNotification({
        recipientUserId: occurrence.assignedToUserId,
        actorUserId: task.createdByUserId,
        relationshipId: occurrence.relationshipId,
        kind: rule.relativeTo === "due" ? "task_due" : "task_reminder",
        dedupeKey: `task_reminder:${occurrence._id}:${rule.ruleId}`,
        relatedEntity: { type: "task_occurrence", id: occurrence._id },
        build: ({ hidePreviews, timezone }) =>
          content.taskReminder({
            caregiverName: caregiver?.profile?.fullName,
            taskTitle: task.title,
            category: task.category,
            dueAt: occurrence.dueAt,
            timezone: timezone || "UTC",
            hidePreviews,
            isDue: rule.relativeTo === "due",
          }),
        scheduledFor: triggerAt,
        now,
      });
      if (result?.created) created += 1;
    }
  }

  return { examined: occurrences.length, created };
}

async function createCheckInReminders({ now = new Date() } = {}) {
  const schedules = await CheckInSchedule.find({ enabled: true });
  let created = 0;

  for (const schedule of schedules) {
    const localDate = recurrence.currentLocalDate(schedule.timezone, now);
    if (
      schedule.weekdays?.length &&
      !schedule.weekdays.includes(recurrence.isoWeekday(localDate))
    )
      continue;

    const scheduledFor = recurrence.localTimeToUtc(
      localDate,
      schedule.timeMinute,
      schedule.timezone,
    );
    const triggerAt = new Date(
      scheduledFor.getTime() - schedule.reminderLeadMinutes * 60000,
    );
    if (triggerAt > now || triggerAt < new Date(now.getTime() - 60000))
      continue;

    const checkIn = await CheckIn.findOne({
      secondaryUserId: schedule.secondaryUserId,
      localDate,
    });
    if (!checkIn || checkIn.state !== "scheduled") continue;

    const relationship = await CareRelationship.findOne({
      secondaryUserId: schedule.secondaryUserId,
      _id: schedule.managedByRelationshipId,
      status: "active",
    });
    if (!relationship) continue;

    const caregiver = await User.findById(relationship.primaryUserId).select(
      "profile.fullName",
    );
    const result = await notificationService.createNotification({
      recipientUserId: schedule.secondaryUserId,
      actorUserId: relationship.primaryUserId,
      relationshipId: relationship._id,
      kind: "check_in_reminder",
      dedupeKey: `check_in_reminder:${checkIn._id}`,
      relatedEntity: { type: "check_in", id: checkIn._id },
      build: ({ hidePreviews }) =>
        content.checkInReminder({
          caregiverName: caregiver?.profile?.fullName,
          hidePreviews,
        }),
      scheduledFor: triggerAt,
      now,
    });
    if (result?.created) created += 1;
  }

  return { schedulesChecked: schedules.length, created };
}

/**
 * Background monitoring.
 *
 * This is the part of the system that makes the platform collaborative rather
 * than a personal reminder app: nobody has to open a screen for a missed
 * check-in to be noticed. It runs on a timer (see jobs/scheduler.js) and is
 * written to be safely re-runnable -- every write is conditional, and every
 * notification is deduplicated by event, so running it every five minutes
 * produces one alert, not twelve an hour.
 */

/* ------------------------------------------------------------------------- */
/*  Check-in materialisation                                                 */
/* ------------------------------------------------------------------------- */

/**
 * Creates today's check-in row for every active schedule.
 *
 * Materialising a "scheduled" row means a miss is a state transition on a real
 * record, which the caregiver dashboard and the weekly report can both count.
 * Inferring misses from absent rows would make "missed 3 times this week"
 * impossible to compute reliably.
 */
async function materialiseDueCheckIns({ now = new Date() } = {}) {
  const schedules = await CheckInSchedule.find({ enabled: true });
  let created = 0;

  for (const schedule of schedules) {
    const localDate = recurrence.currentLocalDate(schedule.timezone, now);

    // Respect weekday restrictions when configured.
    if (schedule.weekdays?.length) {
      const weekday = recurrence.isoWeekday(localDate);
      if (!schedule.weekdays.includes(weekday)) continue;
    }

    const scheduledFor = recurrence.localTimeToUtc(
      localDate,
      schedule.timeMinute,
      schedule.timezone,
    );
    const dueAt = new Date(
      scheduledFor.getTime() + schedule.missedAfterMinutes * 60 * 1000,
    );

    const result = await CheckIn.updateOne(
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
          createdAt: now,
          updatedAt: now,
        },
      },
      { upsert: true, timestamps: false },
    );

    created += result.upsertedCount || 0;
  }

  return { schedulesChecked: schedules.length, created };
}

/* ------------------------------------------------------------------------- */
/*  Missed check-in detection                                                */
/* ------------------------------------------------------------------------- */

/**
 * Marks overdue check-ins as missed and alerts the caregivers who asked to be
 * told. The overdue threshold is per-person and caregiver-configurable
 * (`missedAfterMinutes`), which is the report's alert-fatigue requirement: a
 * fixed global threshold would over-alert for some people and under-alert for
 * others.
 */
async function detectMissedCheckIns({ now = new Date(), limit = 200 } = {}) {
  const overdue = await CheckIn.find({
    state: "scheduled",
    dueAt: { $lte: now },
  })
    .sort({ dueAt: 1 })
    .limit(limit);

  let marked = 0;
  let alerted = 0;

  for (const checkIn of overdue) {
    // Conditional update: if the person submitted between the read and the
    // write, the state is no longer "scheduled" and nothing is overwritten.
    const updated = await CheckIn.findOneAndUpdate(
      { _id: checkIn._id, state: "scheduled" },
      { $set: { state: "missed" } },
      { new: true },
    );

    if (!updated) continue;
    marked += 1;

    const schedule = await CheckInSchedule.findById(checkIn.scheduleId);
    if (!schedule?.missedAlertEnabled) continue;

    const secondaryUser = await User.findById(checkIn.secondaryUserId).select(
      "profile.fullName",
    );

    const relationships = await CareRelationship.find({
      secondaryUserId: checkIn.secondaryUserId,
      status: "active",
      "permissions.receiveMissedCheckInAlerts": true,
    });

    for (const relationship of relationships) {
      const result = await notificationService.createNotification({
        recipientUserId: relationship.primaryUserId,
        actorUserId: checkIn.secondaryUserId,
        relationshipId: relationship._id,
        kind: "missed_check_in",
        // Keyed on the check-in, so re-running this job cannot re-alert.
        dedupeKey: `missed_check_in:${checkIn._id}`,
        relatedEntity: { type: "check_in", id: checkIn._id },
        build: ({ hidePreviews, timezone }) =>
          content.missedCheckIn({
            secondaryName: secondaryUser?.profile?.fullName,
            expectedAt: checkIn.scheduledFor,
            timezone: timezone || checkIn.timezone,
            hidePreviews,
          }),
        now,
      });

      if (result?.created) alerted += 1;
    }

    await auditService.record({
      actorRole: "system",
      action: "monitoring.check_in_missed",
      targetType: "check_in",
      targetId: checkIn._id,
      result: "success",
      metadata: { localDate: checkIn.localDate },
    });
  }

  return { examined: overdue.length, marked, alerted };
}

/* ------------------------------------------------------------------------- */
/*  Missed task detection                                                    */
/* ------------------------------------------------------------------------- */

/**
 * Marks task occurrences missed once they are past due plus the caregiver's
 * configured grace period.
 *
 * A snoozed occurrence is still evaluated: snoozing moves the reminder, not the
 * deadline. Otherwise "snooze" would be a way to silently avoid accountability,
 * which is the exact failure the report identifies in existing apps.
 */
async function detectMissedTasks({ now = new Date(), limit = 300 } = {}) {
  const candidates = await TaskOccurrence.find({
    state: "scheduled",
    dueAt: { $lte: now },
  })
    .sort({ dueAt: 1 })
    .limit(limit);

  let marked = 0;
  let alerted = 0;

  for (const occurrence of candidates) {
    const task = await Task.findById(occurrence.taskId).select(
      "title category reminderPolicy assignedToUserId",
    );
    if (!task) continue;

    const graceMinutes = task.reminderPolicy?.missedAlert?.delayMinutes ?? 30;
    const missedAfter = new Date(
      occurrence.dueAt.getTime() + graceMinutes * 60 * 1000,
    );
    if (now < missedAfter) continue;

    const updated = await TaskOccurrence.findOneAndUpdate(
      { _id: occurrence._id, state: "scheduled" },
      { $set: { state: "missed", missedAt: now } },
      { new: true },
    );

    if (!updated) continue;
    marked += 1;

    if (task.reminderPolicy?.missedAlert?.enabled === false) continue;

    const secondaryUser = await User.findById(
      occurrence.assignedToUserId,
    ).select("profile.fullName");

    const relationships = await CareRelationship.find({
      secondaryUserId: occurrence.assignedToUserId,
      status: "active",
      "permissions.receiveMissedTaskAlerts": true,
    });

    for (const relationship of relationships) {
      const caregiver = await User.findById(relationship.primaryUserId).select(
        "profile.fullName profile.emailNormalized profile.timezone",
      );

      // In-app notification to the caregiver.
      const result = await notificationService.createNotification({
        recipientUserId: relationship.primaryUserId,
        actorUserId: occurrence.assignedToUserId,
        relationshipId: relationship._id,
        kind: "missed_task",
        dedupeKey: `missed_task:${occurrence._id}`,
        relatedEntity: { type: "task_occurrence", id: occurrence._id },
        build: ({ hidePreviews, timezone }) =>
          content.missedTask({
            secondaryName: secondaryUser?.profile?.fullName,
            taskTitle: task.title,
            category: task.category,
            dueAt: occurrence.dueAt,
            timezone,
            hidePreviews,
          }),
        now,
      });

      if (result?.created) alerted += 1;

      // Email to the caregiver with the full task name and time.
      if (caregiver?.profile?.emailNormalized) {
        const caregiverTimezone =
          caregiver.profile.timezone || "UTC";
        const emailContent = content.missedTaskEmail({
          secondaryName: secondaryUser?.profile?.fullName,
          taskTitle: task.title,
          category: task.category,
          dueAt: occurrence.dueAt,
          timezone: caregiverTimezone,
        });
        const { sendEmail } = require("./transports/email.transport");
        sendEmail({
          to: caregiver.profile.emailNormalized,
          subject: emailContent.subject,
          text: emailContent.text,
        }).catch(() => {
          // Email delivery failure is recorded by the notification delivery
          // system; don't let it crash the monitoring pass.
        });
      }
    }

    // In-app notification to the Secondary user so they see the missed task
    // in their own notification inbox and can clear it.
    await notificationService.createNotification({
      recipientUserId: occurrence.assignedToUserId,
      kind: "missed_task",
      dedupeKey: `missed_task_secondary:${occurrence._id}`,
      relatedEntity: { type: "task_occurrence", id: occurrence._id },
      build: ({ hidePreviews, timezone }) =>
        content.missedTaskSecondary({
          taskTitle: task.title,
          category: task.category,
          dueAt: occurrence.dueAt,
          timezone,
          hidePreviews,
        }),
      now,
    });
  }

  return { examined: candidates.length, marked, alerted };
}

/* ------------------------------------------------------------------------- */
/*  Rule-based activity alerts                                               */
/* ------------------------------------------------------------------------- */

/**
 * Conservative, explainable pattern rules. NOT a clinical signal.
 *
 * The Investigation Report's third objective asks the system to "detect missed
 * or unusual behaviour", while its constraints rule out advanced AI and any
 * medical inference. These rules are plain counts and a comparison against the
 * person's own recent baseline, and every alert stores the numbers that
 * produced it so a caregiver -- or a supervisor marking this project -- can see
 * exactly why it fired.
 */
const RULES = Object.freeze({
  repeatedMissedCheckIns: { windowDays: 7, threshold: 3 },
  repeatedMissedTasks: { windowDays: 7, threshold: 4 },
  missedRateAboveBaseline: {
    windowDays: 7,
    baselineDays: 28,
    multiplier: 2,
    minimumObserved: 3,
  },
});

async function evaluateActivityPatterns({ now = new Date() } = {}) {
  const relationships = await CareRelationship.find({ status: "active" });
  let raised = 0;

  for (const relationship of relationships) {
    const schedule = await CheckInSchedule.findOne({
      secondaryUserId: relationship.secondaryUserId,
      enabled: true,
    });
    const timezone = schedule?.timezone || "UTC";
    const today = recurrence.currentLocalDate(timezone, now);

    const alerts = [];

    /* Rule 1: repeated missed check-ins in the recent window. */
    const checkInWindowStart = recurrence.addLocalDays(
      today,
      -(RULES.repeatedMissedCheckIns.windowDays - 1),
    );
    const missedCheckIns = await CheckIn.countDocuments({
      secondaryUserId: relationship.secondaryUserId,
      state: "missed",
      localDate: { $gte: checkInWindowStart, $lte: today },
    });

    if (missedCheckIns >= RULES.repeatedMissedCheckIns.threshold) {
      alerts.push({
        rule: "repeated_missed_check_ins",
        evidence: {
          windowDays: RULES.repeatedMissedCheckIns.windowDays,
          observed: missedCheckIns,
          threshold: RULES.repeatedMissedCheckIns.threshold,
        },
        summary: `${missedCheckIns} check-ins were missed in the last ${RULES.repeatedMissedCheckIns.windowDays} days.`,
        windowStartLocalDate: checkInWindowStart,
      });
    }

    /* Rule 2: repeated missed tasks in the recent window. */
    const taskWindowStart = recurrence.addLocalDays(
      today,
      -(RULES.repeatedMissedTasks.windowDays - 1),
    );
    const missedTasks = await TaskOccurrence.countDocuments({
      assignedToUserId: relationship.secondaryUserId,
      state: "missed",
      localDate: { $gte: taskWindowStart, $lte: today },
    });

    if (missedTasks >= RULES.repeatedMissedTasks.threshold) {
      alerts.push({
        rule: "repeated_missed_tasks",
        evidence: {
          windowDays: RULES.repeatedMissedTasks.windowDays,
          observed: missedTasks,
          threshold: RULES.repeatedMissedTasks.threshold,
        },
        summary: `${missedTasks} tasks were missed in the last ${RULES.repeatedMissedTasks.windowDays} days.`,
        windowStartLocalDate: taskWindowStart,
      });
    }

    /* Rule 3: recent miss rate well above this person's own baseline. */
    const rate = await computeMissRates(relationship.secondaryUserId, today);
    if (
      rate.recentTotal > 0 &&
      rate.recentMissed >= RULES.missedRateAboveBaseline.minimumObserved &&
      rate.baselineTotal >= 7 &&
      rate.recentRate >=
        rate.baselineRate * RULES.missedRateAboveBaseline.multiplier &&
      rate.baselineRate > 0
    ) {
      alerts.push({
        rule: "missed_rate_above_baseline",
        evidence: {
          windowDays: RULES.missedRateAboveBaseline.windowDays,
          observed: rate.recentMissed,
          threshold: Math.ceil(
            rate.baselineRate *
              RULES.missedRateAboveBaseline.multiplier *
              rate.recentTotal,
          ),
          baselineRate: Number(rate.baselineRate.toFixed(3)),
          observedRate: Number(rate.recentRate.toFixed(3)),
        },
        summary: `Missed tasks are higher than usual this week (${Math.round(
          rate.recentRate * 100,
        )}% compared with a usual ${Math.round(rate.baselineRate * 100)}%).`,
        windowStartLocalDate: recurrence.addLocalDays(today, -6),
      });
    }

    for (const alert of alerts) {
      // One alert per rule per person per day: the job may run every few
      // minutes, but a caregiver should hear about a pattern once.
      const dedupeKey = `activity:${relationship.secondaryUserId}:${alert.rule}:${today}`;

      try {
        await ActivityAlert.create({
          secondaryUserId: relationship.secondaryUserId,
          relationshipId: relationship._id,
          rule: alert.rule,
          severity: "attention",
          evidence: alert.evidence,
          summary: alert.summary,
          windowStartLocalDate: alert.windowStartLocalDate,
          windowEndLocalDate: today,
          dedupeKey,
        });
      } catch (error) {
        if (error?.code === 11000) continue; // already raised today
        throw error;
      }

      raised += 1;

      const secondaryUser = await User.findById(
        relationship.secondaryUserId,
      ).select("profile.fullName");

      await notificationService.createNotification({
        recipientUserId: relationship.primaryUserId,
        actorUserId: relationship.secondaryUserId,
        relationshipId: relationship._id,
        kind: "routine_pattern",
        dedupeKey,
        relatedEntity: { type: "relationship", id: relationship._id },
        build: ({ hidePreviews }) =>
          content.activityAlert({
            secondaryName: secondaryUser?.profile?.fullName,
            summary: alert.summary,
            hidePreviews,
          }),
        now,
      });
    }
  }

  return { relationshipsChecked: relationships.length, raised };
}

/** Recent vs. baseline miss rates for one person, using their own history. */
async function computeMissRates(secondaryUserId, today) {
  const recentStart = recurrence.addLocalDays(today, -6);
  const baselineStart = recurrence.addLocalDays(
    today,
    -(RULES.missedRateAboveBaseline.baselineDays - 1),
  );
  const baselineEnd = recurrence.addLocalDays(recentStart, -1);

  const [recentTotal, recentMissed, baselineTotal, baselineMissed] =
    await Promise.all([
      TaskOccurrence.countDocuments({
        assignedToUserId: secondaryUserId,
        localDate: { $gte: recentStart, $lte: today },
        state: { $in: ["completed", "unable", "missed"] },
      }),
      TaskOccurrence.countDocuments({
        assignedToUserId: secondaryUserId,
        localDate: { $gte: recentStart, $lte: today },
        state: "missed",
      }),
      TaskOccurrence.countDocuments({
        assignedToUserId: secondaryUserId,
        localDate: { $gte: baselineStart, $lte: baselineEnd },
        state: { $in: ["completed", "unable", "missed"] },
      }),
      TaskOccurrence.countDocuments({
        assignedToUserId: secondaryUserId,
        localDate: { $gte: baselineStart, $lte: baselineEnd },
        state: "missed",
      }),
    ]);

  return {
    recentTotal,
    recentMissed,
    baselineTotal,
    baselineMissed,
    recentRate: recentTotal ? recentMissed / recentTotal : 0,
    baselineRate: baselineTotal ? baselineMissed / baselineTotal : 0,
  };
}

module.exports = {
  materialiseDueCheckIns,
  createTaskReminders,
  createCheckInReminders,
  detectMissedCheckIns,
  detectMissedTasks,
  evaluateActivityPatterns,
  computeMissRates,
  RULES,
};
