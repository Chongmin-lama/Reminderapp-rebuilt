const test = require("node:test");
const assert = require("node:assert/strict");

process.env.NODE_ENV = "test";
process.env.JWT_ACCESS_SECRET =
  "test-only-secret-that-is-longer-than-thirty-two-characters";

const {
  summariseOccurrences,
  partitionByUrgency,
  rollUpTotals,
  emptyTotals,
} = require("../src/services/dashboard.service");

/* ---------------------------- completion rate ---------------------------- */

test("completion rate is measured over resolved tasks, not the whole day", () => {
  // At 9am with 8 tasks still pending, a naive rate would report 20% and tell
  // the caregiver something alarming and false.
  const summary = summariseOccurrences({ completed: 2, scheduled: 8 });

  assert.equal(summary.completionRate, 1);
  assert.equal(summary.pending, 8);
  assert.equal(summary.total, 10);
});

test("missed and unable-to-complete both count against the rate", () => {
  const summary = summariseOccurrences({ completed: 3, missed: 1, unable: 1 });

  assert.equal(summary.resolvedCount, 5);
  assert.equal(summary.completionRate, 0.6);
});

test("cancelled tasks are excluded entirely", () => {
  // A task the caregiver withdrew is not a failure by the person supported.
  const summary = summariseOccurrences({ completed: 2, missed: 1, cancelled: 5 });

  assert.equal(summary.total, 3);
  assert.equal(summary.resolvedCount, 3);
  assert.equal(summary.completionRate, Number((2 / 3).toFixed(3)));
  assert.equal(summary.cancelled, 5);
});

test("a day with nothing resolved yet reports null, not zero", () => {
  // null renders as "no data yet"; 0 would render as total failure.
  const summary = summariseOccurrences({ scheduled: 4 });

  assert.equal(summary.completionRate, null);
  assert.equal(summary.pending, 4);
});

test("an empty day produces zeroes and no rate", () => {
  const summary = summariseOccurrences({});

  assert.equal(summary.total, 0);
  assert.equal(summary.completionRate, null);
});

test("a perfect day reports exactly 1", () => {
  assert.equal(summariseOccurrences({ completed: 6 }).completionRate, 1);
});

/* ------------------------------- urgency -------------------------------- */

const NOW = new Date("2026-06-01T10:00:00Z");

function occurrence(state, minutesFromNow) {
  return {
    state,
    dueAt: new Date(NOW.getTime() + minutesFromNow * 60000).toISOString(),
    scheduledStartAt: new Date(NOW.getTime() + minutesFromNow * 60000).toISOString(),
  };
}

test("overdue, due-soon and later are separated correctly", () => {
  const result = partitionByUrgency(
    [
      occurrence("scheduled", -120),
      occurrence("scheduled", -5),
      occurrence("scheduled", 30),
      occurrence("scheduled", 240),
    ],
    NOW
  );

  assert.equal(result.overdue.length, 2);
  assert.equal(result.dueSoon.length, 1);
  assert.equal(result.later.length, 1);
});

test("already-resolved tasks are never counted as urgent", () => {
  const result = partitionByUrgency(
    [
      occurrence("completed", -120),
      occurrence("missed", -120),
      occurrence("cancelled", -120),
      occurrence("scheduled", -120),
    ],
    NOW
  );

  assert.equal(result.overdue.length, 1);
});

/* -------------------------------- roll-up -------------------------------- */

function person(overrides = {}) {
  return {
    tasks: {
      total: 4,
      completed: 3,
      unableToComplete: 0,
      missed: 1,
      pending: 0,
      cancelled: 0,
      resolvedCount: 4,
      overdueNow: 0,
    },
    checkIn: { todayState: "submitted" },
    activityAlerts: [],
    needsAttention: false,
    ...overrides,
  };
}

test("totals aggregate across everyone the caregiver supports", () => {
  const totals = rollUpTotals([person(), person()]);

  assert.equal(totals.peopleSupported, 2);
  assert.equal(totals.tasksToday, 8);
  assert.equal(totals.completedToday, 6);
  assert.equal(totals.completionRate, 0.75);
  assert.equal(totals.checkedInToday, 2);
});

test("withheld sections are skipped, not counted as zero", () => {
  // A caregiver without viewTaskStatus should not silently drag the group
  // completion rate down.
  const totals = rollUpTotals([person(), person({ tasks: { withheld: true } })]);

  assert.equal(totals.tasksToday, 4);
  assert.equal(totals.completedToday, 3);
  assert.equal(totals.completionRate, 0.75);
});

test("check-in states are counted into the right buckets", () => {
  const totals = rollUpTotals([
    person({ checkIn: { todayState: "submitted" } }),
    person({ checkIn: { todayState: "missed" } }),
    person({ checkIn: { todayState: "scheduled" } }),
    person({ checkIn: { withheld: true } }),
  ]);

  assert.equal(totals.checkedInToday, 1);
  assert.equal(totals.missedCheckInToday, 1);
  assert.equal(totals.awaitingCheckIn, 1);
});

test("people needing attention and open alerts are surfaced in the totals", () => {
  const totals = rollUpTotals([
    person({ needsAttention: true, activityAlerts: [{ id: "1" }, { id: "2" }] }),
    person(),
  ]);

  assert.equal(totals.peopleNeedingAttention, 1);
  assert.equal(totals.openActivityAlerts, 2);
});

test("a caregiver with no connections gets a clean empty shape", () => {
  const totals = rollUpTotals([]);

  assert.deepEqual(totals, emptyTotals());
  assert.equal(totals.completionRate, null);
});
