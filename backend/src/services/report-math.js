/**
 * Report arithmetic.
 *
 * Kept separate from the database so every figure that appears in a PDF or CSV
 * is directly testable. The report screens replaced a hardcoded `days` array,
 * so the correctness of these functions is the difference between a real report
 * and a decorative one.
 */

/**
 * Ordinal answers converted to numbers so a trend can be drawn.
 *
 * Direction matters and is easy to get wrong: for mood, energy and sleep a
 * HIGHER score is better. For stress a higher score means MORE stress, which is
 * worse. The field is named `stressLevel` everywhere to keep that explicit
 * rather than relying on the reader to remember.
 */
const SCORES = Object.freeze({
  mood: { very_good: 5, good: 4, okay: 3, low: 2, very_low: 1 },
  energy: { high: 3, normal: 2, low: 1 },
  sleep: { good: 3, average: 2, poor: 1 },
  stress: { not_stressed: 1, slightly_stressed: 2, very_stressed: 3 },
  activities: { completed: 3, partially_completed: 2, not_completed: 1 },
});

const SCALE_MAX = Object.freeze({
  mood: 5,
  energy: 3,
  sleep: 3,
  stressLevel: 3,
  activities: 3,
});

/** Human labels used in exports, so a CSV is readable without a key. */
const LABELS = Object.freeze({
  mood: {
    very_good: "Very good",
    good: "Good",
    okay: "Okay",
    low: "Low",
    very_low: "Very low",
  },
  energy: { high: "High", normal: "Normal", low: "Low" },
  sleep: { good: "Good", average: "Average", poor: "Poor" },
  stress: {
    not_stressed: "Not stressed",
    slightly_stressed: "Slightly stressed",
    very_stressed: "Very stressed",
  },
  activities: {
    completed: "Completed",
    partially_completed: "Partly completed",
    not_completed: "Not completed",
  },
  taskState: {
    scheduled: "Pending",
    completed: "Completed",
    unable: "Unable to complete",
    missed: "Missed",
    cancelled: "Cancelled",
  },
});

function round(value, places = 2) {
  if (value === null || value === undefined || Number.isNaN(value)) return null;
  const factor = 10 ** places;
  return Math.round(value * factor) / factor;
}

/**
 * Task figures for a period.
 *
 * Cancelled occurrences are excluded from every denominator: a task the
 * caregiver withdrew is not a failure by the person supported. The completion
 * rate is measured over RESOLVED occurrences, so a period that is still in
 * progress is not reported as poor adherence merely because it has not finished.
 */
function summariseTasks(occurrences = []) {
  const byState = { scheduled: 0, completed: 0, unable: 0, missed: 0, cancelled: 0 };
  const byCategory = {};
  let onTime = 0;
  let late = 0;

  for (const occurrence of occurrences) {
    byState[occurrence.state] = (byState[occurrence.state] || 0) + 1;

    const category = occurrence.snapshot?.category || "general";
    byCategory[category] = byCategory[category] || { total: 0, completed: 0, missed: 0 };
    if (occurrence.state !== "cancelled") byCategory[category].total += 1;
    if (occurrence.state === "completed") byCategory[category].completed += 1;
    if (occurrence.state === "missed") byCategory[category].missed += 1;

    if (occurrence.completion?.timing === "on_time") onTime += 1;
    if (occurrence.completion?.timing === "late") late += 1;
  }

  const resolved = byState.completed + byState.unable + byState.missed;
  const accountable = resolved + byState.scheduled;

  return {
    total: accountable,
    completed: byState.completed,
    unableToComplete: byState.unable,
    missed: byState.missed,
    pending: byState.scheduled,
    cancelled: byState.cancelled,
    resolved,
    completionRate: resolved ? round(byState.completed / resolved, 3) : null,
    onTime,
    late,
    punctualityRate: onTime + late ? round(onTime / (onTime + late), 3) : null,
    byCategory,
  };
}

/**
 * Check-in figures, including the mood, sleep and stress trends the report
 * requires for weekly and monthly views.
 *
 * Averages are computed over SUBMITTED check-ins only. Counting a missed day as
 * a zero would drag the mood average down and imply a wellbeing decline when
 * the only fact available is that no check-in was recorded.
 */
function summariseCheckIns(checkIns = []) {
  const submitted = checkIns.filter((item) => item.state === "submitted");
  const missed = checkIns.filter((item) => item.state === "missed");

  const totals = { mood: 0, energy: 0, sleep: 0, stressLevel: 0, activities: 0 };
  const counts = { mood: 0, energy: 0, sleep: 0, stressLevel: 0, activities: 0 };
  const distribution = { mood: {}, energy: {}, sleep: {}, stress: {}, activities: {} };

  const series = [];

  for (const checkIn of submitted) {
    const answers = checkIn.answers || {};
    const point = { localDate: checkIn.localDate };

    for (const field of ["mood", "energy", "sleep", "activities"]) {
      const value = answers[field];
      if (!value) continue;
      distribution[field][value] = (distribution[field][value] || 0) + 1;
      const score = SCORES[field][value];
      if (score === undefined) continue;
      totals[field] += score;
      counts[field] += 1;
      point[field] = score;
    }

    if (answers.stress) {
      distribution.stress[answers.stress] = (distribution.stress[answers.stress] || 0) + 1;
      const score = SCORES.stress[answers.stress];
      if (score !== undefined) {
        totals.stressLevel += score;
        counts.stressLevel += 1;
        point.stressLevel = score;
      }
    }

    series.push(point);
  }

  const averages = {};
  for (const field of Object.keys(totals)) {
    averages[field] = counts[field] ? round(totals[field] / counts[field], 2) : null;
  }

  return {
    expected: checkIns.length,
    submitted: submitted.length,
    missed: missed.length,
    submissionRate: checkIns.length ? round(submitted.length / checkIns.length, 3) : null,
    averages,
    scaleMax: SCALE_MAX,
    distribution,
    // Ordered oldest-first so a chart can plot it directly.
    trend: series.sort((a, b) => a.localDate.localeCompare(b.localDate)),
    currentStreakDays: computeStreak(checkIns),
  };
}

/** Consecutive submitted days ending at the most recent dated entry. */
function computeStreak(checkIns = []) {
  const sorted = [...checkIns].sort((a, b) => b.localDate.localeCompare(a.localDate));
  let streak = 0;

  for (const checkIn of sorted) {
    // A day that has not become due yet must not break the streak.
    if (checkIn.state === "scheduled") continue;
    if (checkIn.state !== "submitted") break;
    streak += 1;
  }

  return streak;
}

/**
 * Compares the first and second half of a period so a report can say whether
 * something is improving or declining, without claiming any clinical meaning.
 */
function describeDirection(trend = [], field) {
  const points = trend.filter((point) => point[field] !== undefined);
  if (points.length < 4) return { direction: "not_enough_data", change: null };

  const midpoint = Math.floor(points.length / 2);
  const earlier = points.slice(0, midpoint);
  const later = points.slice(midpoint);

  const average = (list) =>
    list.reduce((sum, point) => sum + point[field], 0) / (list.length || 1);

  const change = round(average(later) - average(earlier), 2);

  // A deliberately wide dead band: day-to-day variation in a 1-5 self-report is
  // normal, and calling every wobble a "decline" would be alarming and wrong.
  if (change === null || Math.abs(change) < 0.4) return { direction: "steady", change };
  return { direction: change > 0 ? "up" : "down", change };
}

/** Groups occurrences and check-ins into day rows for the daily breakdown. */
function buildDailyBreakdown(localDates, occurrences, checkIns) {
  const occurrencesByDate = new Map();
  for (const occurrence of occurrences) {
    const list = occurrencesByDate.get(occurrence.localDate) || [];
    list.push(occurrence);
    occurrencesByDate.set(occurrence.localDate, list);
  }

  const checkInsByDate = new Map(checkIns.map((item) => [item.localDate, item]));

  return localDates.map((localDate) => {
    const dayOccurrences = occurrencesByDate.get(localDate) || [];
    const tasks = summariseTasks(dayOccurrences);
    const checkIn = checkInsByDate.get(localDate);

    return {
      localDate,
      tasks: {
        total: tasks.total,
        completed: tasks.completed,
        missed: tasks.missed,
        unableToComplete: tasks.unableToComplete,
        pending: tasks.pending,
        completionRate: tasks.completionRate,
      },
      checkIn: checkIn
        ? {
            state: checkIn.state,
            submittedAt: checkIn.submittedAt,
            mood: checkIn.answers?.mood,
            energy: checkIn.answers?.energy,
            sleep: checkIn.answers?.sleep,
            stress: checkIn.answers?.stress,
            activities: checkIn.answers?.activities,
          }
        : { state: "not_scheduled" },
    };
  });
}

module.exports = {
  SCORES,
  SCALE_MAX,
  LABELS,
  round,
  summariseTasks,
  summariseCheckIns,
  computeStreak,
  describeDirection,
  buildDailyBreakdown,
};
