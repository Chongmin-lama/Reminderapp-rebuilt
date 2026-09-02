/**
 * Timezone-correct recurrence expansion.
 *
 * A task is stored as a rule (local date + local minute + recurrence) and is
 * materialised into dated TaskOccurrence rows. Two properties matter:
 *
 *  1. "08:00 every day" must stay 08:00 for the user across a daylight-saving
 *     change, so we resolve local wall-clock time to UTC per occurrence rather
 *     than adding fixed 24-hour offsets to a starting instant.
 *  2. Expansion is bounded and deterministic, so an "infinitely repeating" task
 *     never tries to create infinite rows.
 *
 * No third-party date library is used: Intl.DateTimeFormat gives correct zone
 * offsets from the platform's own IANA database.
 */

const MS_PER_MINUTE = 60 * 1000;
const MS_PER_DAY = 24 * 60 * MS_PER_MINUTE;

/** Parses "YYYY-MM-DD" into numeric parts without timezone interpretation. */
function parseLocalDate(localDate) {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(localDate);
  if (!match) throw new Error(`Invalid local date: ${localDate}`);
  return {
    year: Number(match[1]),
    month: Number(match[2]),
    day: Number(match[3]),
  };
}

function formatLocalDate({ year, month, day }) {
  return `${String(year).padStart(4, "0")}-${String(month).padStart(2, "0")}-${String(
    day
  ).padStart(2, "0")}`;
}

/** Days in a month, honouring leap years. */
function daysInMonth(year, month) {
  return new Date(Date.UTC(year, month, 0)).getUTCDate();
}

/** Adds whole days to a local calendar date, with no timezone involved. */
function addLocalDays(localDate, days) {
  const { year, month, day } = parseLocalDate(localDate);
  const shifted = new Date(Date.UTC(year, month - 1, day + days));
  return formatLocalDate({
    year: shifted.getUTCFullYear(),
    month: shifted.getUTCMonth() + 1,
    day: shifted.getUTCDate(),
  });
}

/**
 * ISO weekday for a local date: 1 = Monday .. 7 = Sunday.
 * Uses a UTC date purely as a calendar calculator, so no zone is applied.
 */
function isoWeekday(localDate) {
  const { year, month, day } = parseLocalDate(localDate);
  const weekday = new Date(Date.UTC(year, month - 1, day)).getUTCDay();
  return weekday === 0 ? 7 : weekday;
}

/**
 * The offset, in minutes, of `timeZone` from UTC at a given instant.
 * Positive means ahead of UTC (Asia/Kathmandu = +345).
 */
function zoneOffsetMinutes(instant, timeZone) {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone,
    hour12: false,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  }).formatToParts(instant);

  const field = {};
  for (const part of parts) {
    if (part.type !== "literal") field[part.type] = Number(part.value);
  }

  // Intl renders hour 24 for midnight in some environments.
  const hour = field.hour === 24 ? 0 : field.hour;

  const asUtc = Date.UTC(
    field.year,
    field.month - 1,
    field.day,
    hour,
    field.minute,
    field.second
  );

  return (asUtc - instant.getTime()) / MS_PER_MINUTE;
}

/**
 * Converts a local wall-clock time in a zone to the correct UTC instant.
 *
 * Iterates twice because the offset itself depends on the instant we are
 * solving for; the second pass settles DST boundaries. Where a wall time does
 * not exist (spring-forward gap) this lands on the following real instant,
 * which is the desired behaviour for a reminder: it fires rather than vanishes.
 */
function localTimeToUtc(localDate, minuteOfDay, timeZone) {
  const { year, month, day } = parseLocalDate(localDate);
  const naiveUtc = Date.UTC(year, month - 1, day, 0, minuteOfDay);

  let instant = new Date(naiveUtc);
  for (let pass = 0; pass < 2; pass += 1) {
    const offset = zoneOffsetMinutes(instant, timeZone);
    instant = new Date(naiveUtc - offset * MS_PER_MINUTE);
  }
  return instant;
}

/** Today's date in a given zone, as "YYYY-MM-DD". */
function currentLocalDate(timeZone, now = new Date()) {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(now);
  return parts;
}

/**
 * Expands a task schedule into local dates between two bounds (inclusive).
 *
 * `maxOccurrences` is a hard safety stop so a malformed rule can never generate
 * an unbounded write.
 */
function expandLocalDates(schedule, { fromLocalDate, toLocalDate, maxOccurrences = 400 }) {
  const recurrence = schedule.recurrence || {};
  const frequency = recurrence.frequency || "none";
  const interval = Math.max(1, recurrence.interval || 1);
  const start = schedule.startLocalDate;

  const windowStart = fromLocalDate > start ? fromLocalDate : start;
  const hardEnd =
    recurrence.untilLocalDate && recurrence.untilLocalDate < toLocalDate
      ? recurrence.untilLocalDate
      : toLocalDate;

  if (hardEnd < windowStart) return [];

  const dates = [];

  if (frequency === "none") {
    if (start >= windowStart && start <= hardEnd) dates.push(start);
    return dates;
  }

  if (frequency === "daily") {
    // Step from the anchor so "every 3 days" stays aligned to the start date
    // even when the requested window begins mid-cycle.
    let cursor = start;
    let index = 0;
    while (cursor <= hardEnd && dates.length < maxOccurrences) {
      if (cursor >= windowStart) dates.push(cursor);
      index += 1;
      if (recurrence.occurrenceCount && index >= recurrence.occurrenceCount) break;
      cursor = addLocalDays(start, index * interval);
    }
    return dates;
  }

  if (frequency === "weekly") {
    const weekdays = (recurrence.weekdays || []).length
      ? [...recurrence.weekdays].sort((a, b) => a - b)
      : [isoWeekday(start)];

    let cursor = windowStart;
    let emitted = 0;
    while (cursor <= hardEnd && dates.length < maxOccurrences) {
      if (weekdays.includes(isoWeekday(cursor))) {
        // Respect the interval by counting whole weeks from the start week.
        const weeksApart = Math.floor(daysBetween(start, cursor) / 7);
        if (weeksApart >= 0 && weeksApart % interval === 0) {
          dates.push(cursor);
          emitted += 1;
          if (recurrence.occurrenceCount && emitted >= recurrence.occurrenceCount) break;
        }
      }
      cursor = addLocalDays(cursor, 1);
    }
    return dates;
  }

  if (frequency === "monthly") {
    const anchor = parseLocalDate(start);
    const monthDays = (recurrence.monthDays || []).length
      ? [...recurrence.monthDays].sort((a, b) => a - b)
      : [anchor.day];
    const overflow = recurrence.monthOverflowPolicy || "skip";

    let year = anchor.year;
    let month = anchor.month;
    let emitted = 0;
    let guard = 0;

    while (guard < 120 && dates.length < maxOccurrences) {
      guard += 1;
      const monthsApart = (year - anchor.year) * 12 + (month - anchor.month);

      if (monthsApart >= 0 && monthsApart % interval === 0) {
        const lastDay = daysInMonth(year, month);
        for (const requestedDay of monthDays) {
          let day = requestedDay;
          if (requestedDay > lastDay) {
            // The 31st does not exist in every month. "skip" omits it,
            // "last_day" moves it to the final day of that month.
            if (overflow === "skip") continue;
            day = lastDay;
          }
          const candidate = formatLocalDate({ year, month, day });
          if (candidate < windowStart || candidate > hardEnd) continue;
          dates.push(candidate);
          emitted += 1;
          if (recurrence.occurrenceCount && emitted >= recurrence.occurrenceCount) break;
        }
      }

      const cursorDate = formatLocalDate({ year, month, day: 1 });
      if (cursorDate > hardEnd) break;
      if (recurrence.occurrenceCount && emitted >= recurrence.occurrenceCount) break;

      month += 1;
      if (month > 12) {
        month = 1;
        year += 1;
      }
    }

    return dates.sort();
  }

  return dates;
}

/** Whole days between two local dates (b - a). */
function daysBetween(a, b) {
  const first = parseLocalDate(a);
  const second = parseLocalDate(b);
  return Math.round(
    (Date.UTC(second.year, second.month - 1, second.day) -
      Date.UTC(first.year, first.month - 1, first.day)) /
      MS_PER_DAY
  );
}

/**
 * Builds the full occurrence descriptors (local date + UTC start + UTC due)
 * for a task within a window.
 */
function buildOccurrences(task, { fromLocalDate, toLocalDate, maxOccurrences }) {
  const schedule = task.schedule;
  const localDates = expandLocalDates(schedule, {
    fromLocalDate,
    toLocalDate,
    maxOccurrences,
  });

  return localDates.map((localDate) => {
    const scheduledStartAt = localTimeToUtc(localDate, schedule.startMinute, schedule.timezone);
    const dueAt = new Date(
      scheduledStartAt.getTime() + (schedule.dueOffsetMinutes || 0) * MS_PER_MINUTE
    );

    return {
      localDate,
      scheduledStartAt,
      dueAt,
      scheduleRevision: schedule.revision || 1,
    };
  });
}

module.exports = {
  parseLocalDate,
  formatLocalDate,
  addLocalDays,
  daysBetween,
  isoWeekday,
  daysInMonth,
  zoneOffsetMinutes,
  localTimeToUtc,
  currentLocalDate,
  expandLocalDates,
  buildOccurrences,
};
