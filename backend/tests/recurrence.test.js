const test = require("node:test");
const assert = require("node:assert/strict");

process.env.NODE_ENV = "test";
process.env.JWT_ACCESS_SECRET =
  "test-only-secret-that-is-longer-than-thirty-two-characters";

const recurrence = require("../src/services/recurrence.service");

test("resolves a local wall-clock time to UTC for a non-hour offset zone", () => {
  // Asia/Kathmandu is UTC+5:45, which catches code that assumes whole hours.
  const instant = recurrence.localTimeToUtc("2026-06-01", 480, "Asia/Kathmandu");
  assert.equal(instant.toISOString(), "2026-06-01T02:15:00.000Z");
});

test("keeps wall-clock time stable across a daylight-saving transition", () => {
  // US DST begins 2026-03-08. An 08:00 reminder must stay 08:00 for the user.
  const before = recurrence.localTimeToUtc("2026-03-07", 480, "America/New_York");
  const after = recurrence.localTimeToUtc("2026-03-10", 480, "America/New_York");

  assert.equal(before.toISOString(), "2026-03-07T13:00:00.000Z");
  assert.equal(after.toISOString(), "2026-03-10T12:00:00.000Z");

  // The UTC instant moved by one hour precisely because the local time did not.
  const daysApart = 3 * 24 * 60;
  const actualMinutesApart = (after.getTime() - before.getTime()) / 60000;
  assert.equal(actualMinutesApart, daysApart - 60);
});

test("a one-time task produces exactly one occurrence, and only in range", () => {
  const schedule = {
    timezone: "Asia/Kathmandu",
    startLocalDate: "2026-06-10",
    startMinute: 600,
    recurrence: { frequency: "none" },
  };

  assert.deepEqual(
    recurrence.expandLocalDates(schedule, {
      fromLocalDate: "2026-06-01",
      toLocalDate: "2026-06-30",
    }),
    ["2026-06-10"]
  );

  assert.deepEqual(
    recurrence.expandLocalDates(schedule, {
      fromLocalDate: "2026-07-01",
      toLocalDate: "2026-07-31",
    }),
    []
  );
});

test("daily recurrence respects the interval and stays anchored to the start", () => {
  const schedule = {
    timezone: "Asia/Kathmandu",
    startLocalDate: "2026-06-01",
    startMinute: 480,
    recurrence: { frequency: "daily", interval: 3 },
  };

  const dates = recurrence.expandLocalDates(schedule, {
    fromLocalDate: "2026-06-05",
    toLocalDate: "2026-06-14",
  });

  // Anchored to 1 Jun, so the cycle is 1,4,7,10,13 -- a window starting on the
  // 5th must not restart the cycle on the 5th.
  assert.deepEqual(dates, ["2026-06-07", "2026-06-10", "2026-06-13"]);
});

test("daily recurrence honours occurrenceCount", () => {
  const dates = recurrence.expandLocalDates(
    {
      timezone: "Asia/Kathmandu",
      startLocalDate: "2026-06-01",
      startMinute: 480,
      recurrence: { frequency: "daily", interval: 1, occurrenceCount: 4 },
    },
    { fromLocalDate: "2026-06-01", toLocalDate: "2026-12-31" }
  );

  assert.equal(dates.length, 4);
  assert.equal(dates.at(-1), "2026-06-04");
});

test("weekly recurrence selects only the configured weekdays", () => {
  // 2026-06-01 is a Monday. Ask for Mon(1), Wed(3), Fri(5).
  const dates = recurrence.expandLocalDates(
    {
      timezone: "Asia/Kathmandu",
      startLocalDate: "2026-06-01",
      startMinute: 540,
      recurrence: { frequency: "weekly", interval: 1, weekdays: [1, 3, 5] },
    },
    { fromLocalDate: "2026-06-01", toLocalDate: "2026-06-14" }
  );

  assert.deepEqual(dates, [
    "2026-06-01",
    "2026-06-03",
    "2026-06-05",
    "2026-06-08",
    "2026-06-10",
    "2026-06-12",
  ]);
});

test("monthly recurrence skips a day that does not exist in a short month", () => {
  const dates = recurrence.expandLocalDates(
    {
      timezone: "Asia/Kathmandu",
      startLocalDate: "2026-01-31",
      startMinute: 480,
      recurrence: {
        frequency: "monthly",
        interval: 1,
        monthDays: [31],
        monthOverflowPolicy: "skip",
      },
    },
    { fromLocalDate: "2026-01-01", toLocalDate: "2026-04-30" }
  );

  // February has no 31st, so it is skipped rather than silently rolling into
  // March -- a rolled medication reminder would fire on the wrong day.
  assert.deepEqual(dates, ["2026-01-31", "2026-03-31"]);
});

test("monthly recurrence can clamp to the last day instead of skipping", () => {
  const dates = recurrence.expandLocalDates(
    {
      timezone: "Asia/Kathmandu",
      startLocalDate: "2026-01-31",
      startMinute: 480,
      recurrence: {
        frequency: "monthly",
        interval: 1,
        monthDays: [31],
        monthOverflowPolicy: "last_day",
      },
    },
    { fromLocalDate: "2026-01-01", toLocalDate: "2026-03-31" }
  );

  assert.deepEqual(dates, ["2026-01-31", "2026-02-28", "2026-03-31"]);
});

test("recurrence stops at untilLocalDate", () => {
  const dates = recurrence.expandLocalDates(
    {
      timezone: "Asia/Kathmandu",
      startLocalDate: "2026-06-01",
      startMinute: 480,
      recurrence: { frequency: "daily", interval: 1, untilLocalDate: "2026-06-05" },
    },
    { fromLocalDate: "2026-06-01", toLocalDate: "2026-12-31" }
  );

  assert.deepEqual(dates, [
    "2026-06-01",
    "2026-06-02",
    "2026-06-03",
    "2026-06-04",
    "2026-06-05",
  ]);
});

test("an unbounded repeating task can never expand without limit", () => {
  const dates = recurrence.expandLocalDates(
    {
      timezone: "Asia/Kathmandu",
      startLocalDate: "2020-01-01",
      startMinute: 480,
      recurrence: { frequency: "daily", interval: 1 },
    },
    { fromLocalDate: "2020-01-01", toLocalDate: "2099-12-31", maxOccurrences: 50 }
  );

  assert.equal(dates.length, 50);
});

test("buildOccurrences attaches correct UTC start and due instants", () => {
  const task = {
    schedule: {
      timezone: "Asia/Kathmandu",
      startLocalDate: "2026-06-01",
      startMinute: 480, // 08:00 local
      dueOffsetMinutes: 60, // due one hour later
      revision: 2,
      recurrence: { frequency: "daily", interval: 1 },
    },
  };

  const occurrences = recurrence.buildOccurrences(task, {
    fromLocalDate: "2026-06-01",
    toLocalDate: "2026-06-02",
  });

  assert.equal(occurrences.length, 2);
  assert.equal(occurrences[0].scheduledStartAt.toISOString(), "2026-06-01T02:15:00.000Z");
  assert.equal(occurrences[0].dueAt.toISOString(), "2026-06-01T03:15:00.000Z");
  assert.equal(occurrences[0].scheduleRevision, 2);
});

test("leap-year February is handled correctly", () => {
  assert.equal(recurrence.daysInMonth(2028, 2), 29);
  assert.equal(recurrence.daysInMonth(2026, 2), 28);
  assert.equal(recurrence.daysInMonth(2100, 2), 28); // centurial non-leap year
});

test("local date arithmetic crosses month and year boundaries", () => {
  assert.equal(recurrence.addLocalDays("2026-01-31", 1), "2026-02-01");
  assert.equal(recurrence.addLocalDays("2026-12-31", 1), "2027-01-01");
  assert.equal(recurrence.addLocalDays("2026-03-01", -1), "2026-02-28");
  assert.equal(recurrence.daysBetween("2026-06-01", "2026-06-15"), 14);
});
