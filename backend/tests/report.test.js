const test = require("node:test");
const assert = require("node:assert/strict");

process.env.NODE_ENV = "test";
process.env.JWT_ACCESS_SECRET =
  "test-only-secret-that-is-longer-than-thirty-two-characters";

const math = require("../src/services/report-math");
const { resolvePeriod, enumerateDates, MEDICAL_DISCLAIMER } = require("../src/services/report.service");
const { renderCsv, escapeCell } = require("../src/services/export/csv.exporter");
const { renderPdf } = require("../src/services/export/pdf.exporter");

/* ------------------------------ task figures ------------------------------ */

test("cancelled tasks are excluded from every denominator", () => {
  const summary = math.summariseTasks([
    { state: "completed", snapshot: {} },
    { state: "missed", snapshot: {} },
    { state: "cancelled", snapshot: {} },
    { state: "cancelled", snapshot: {} },
  ]);

  assert.equal(summary.total, 2);
  assert.equal(summary.resolved, 2);
  assert.equal(summary.completionRate, 0.5);
  assert.equal(summary.cancelled, 2);
});

test("a period still in progress is not reported as poor adherence", () => {
  const summary = math.summariseTasks([
    { state: "completed", snapshot: {} },
    { state: "scheduled", snapshot: {} },
    { state: "scheduled", snapshot: {} },
  ]);

  assert.equal(summary.completionRate, 1);
  assert.equal(summary.pending, 2);
});

test("punctuality is measured separately from completion", () => {
  const summary = math.summariseTasks([
    { state: "completed", snapshot: {}, completion: { timing: "on_time" } },
    { state: "completed", snapshot: {}, completion: { timing: "late" } },
    { state: "completed", snapshot: {}, completion: { timing: "late" } },
  ]);

  assert.equal(summary.completionRate, 1);
  assert.equal(summary.punctualityRate, Number((1 / 3).toFixed(3)));
});

test("category breakdown supports the medication-tracking view", () => {
  const summary = math.summariseTasks([
    { state: "completed", snapshot: { category: "medication" } },
    { state: "missed", snapshot: { category: "medication" } },
    { state: "completed", snapshot: { category: "exercise" } },
  ]);

  assert.equal(summary.byCategory.medication.total, 2);
  assert.equal(summary.byCategory.medication.missed, 1);
  assert.equal(summary.byCategory.exercise.completed, 1);
});

/* ----------------------------- check-in figures --------------------------- */

function submitted(localDate, answers) {
  return { localDate, state: "submitted", answers };
}

const GOOD = { mood: "good", energy: "normal", sleep: "good", stress: "not_stressed", activities: "completed" };
const POOR = { mood: "low", energy: "low", sleep: "poor", stress: "very_stressed", activities: "not_completed" };

test("averages ignore missed days rather than scoring them zero", () => {
  // Counting a missed day as zero would imply a wellbeing collapse when the
  // only fact available is that no check-in was recorded.
  const summary = math.summariseCheckIns([
    submitted("2026-06-01", GOOD),
    { localDate: "2026-06-02", state: "missed" },
    submitted("2026-06-03", GOOD),
  ]);

  assert.equal(summary.averages.mood, 4);
  assert.equal(summary.submitted, 2);
  assert.equal(summary.missed, 1);
  assert.equal(summary.submissionRate, 0.667);
});

test("stress is scored so that higher means more stress", () => {
  const calm = math.summariseCheckIns([submitted("2026-06-01", GOOD)]);
  const stressed = math.summariseCheckIns([submitted("2026-06-01", POOR)]);

  assert.ok(stressed.averages.stressLevel > calm.averages.stressLevel);
  // Mood runs the other way: higher is better.
  assert.ok(stressed.averages.mood < calm.averages.mood);
});

test("a streak is not broken by a day that is not due yet", () => {
  const streak = math.computeStreak([
    { localDate: "2026-06-03", state: "scheduled" },
    { localDate: "2026-06-02", state: "submitted" },
    { localDate: "2026-06-01", state: "submitted" },
  ]);

  assert.equal(streak, 2);
});

test("a missed day ends the streak", () => {
  const streak = math.computeStreak([
    { localDate: "2026-06-03", state: "submitted" },
    { localDate: "2026-06-02", state: "missed" },
    { localDate: "2026-06-01", state: "submitted" },
  ]);

  assert.equal(streak, 1);
});

/* -------------------------------- trends --------------------------------- */

test("small day-to-day variation is reported as steady, not a decline", () => {
  // A 1-5 self-report wobbles normally. Calling every wobble a decline would be
  // alarming and clinically meaningless.
  const trend = [
    { localDate: "1", mood: 4 },
    { localDate: "2", mood: 3 },
    { localDate: "3", mood: 4 },
    { localDate: "4", mood: 4 },
    { localDate: "5", mood: 3 },
    { localDate: "6", mood: 4 },
  ];

  assert.equal(math.describeDirection(trend, "mood").direction, "steady");
});

test("a sustained fall is reported as a downward direction", () => {
  const trend = [
    { localDate: "1", mood: 5 },
    { localDate: "2", mood: 5 },
    { localDate: "3", mood: 4 },
    { localDate: "4", mood: 2 },
    { localDate: "5", mood: 2 },
    { localDate: "6", mood: 1 },
  ];

  const result = math.describeDirection(trend, "mood");
  assert.equal(result.direction, "down");
  assert.ok(result.change < 0);
});

test("too few points reports insufficient data instead of guessing", () => {
  const result = math.describeDirection([{ localDate: "1", mood: 5 }], "mood");
  assert.equal(result.direction, "not_enough_data");
});

/* --------------------------------- periods -------------------------------- */

test("period keywords resolve to the right ranges", () => {
  assert.deepEqual(resolvePeriod({ period: "daily", localDate: "2026-06-15" }, "UTC"), {
    from: "2026-06-15",
    to: "2026-06-15",
  });

  assert.deepEqual(resolvePeriod({ period: "weekly", localDate: "2026-06-15" }, "UTC"), {
    from: "2026-06-09",
    to: "2026-06-15",
  });

  assert.deepEqual(resolvePeriod({ period: "monthly", localDate: "2026-06-15" }, "UTC"), {
    from: "2026-05-17",
    to: "2026-06-15",
  });
});

test("a custom range with the dates reversed is rejected", () => {
  assert.throws(
    () =>
      resolvePeriod(
        { period: "custom", fromLocalDate: "2026-06-15", toLocalDate: "2026-06-01" },
        "UTC"
      ),
    (error) => error.status === 400
  );
});

test("an excessive custom range is rejected rather than scanning years of data", () => {
  assert.throws(
    () =>
      resolvePeriod(
        { period: "custom", fromLocalDate: "2020-01-01", toLocalDate: "2026-01-01" },
        "UTC"
      ),
    (error) => error.code === "RANGE_TOO_LARGE"
  );
});

test("date enumeration is inclusive of both bounds", () => {
  assert.equal(enumerateDates("2026-06-09", "2026-06-15").length, 7);
  assert.deepEqual(enumerateDates("2026-06-15", "2026-06-15"), ["2026-06-15"]);
});

/* --------------------------------- exports -------------------------------- */

function sampleReport() {
  const dates = ["2026-06-14", "2026-06-15"];
  const occurrences = [
    {
      localDate: "2026-06-14",
      state: "completed",
      snapshot: { title: "Take tablet", category: "medication" },
      completion: { timing: "on_time", note: "Done." },
    },
    { localDate: "2026-06-15", state: "missed", snapshot: { title: "Take tablet", category: "medication" } },
  ];
  const checkIns = [
    { localDate: "2026-06-14", state: "submitted", answers: GOOD },
    { localDate: "2026-06-15", state: "missed" },
  ];

  return {
    generatedAt: new Date("2026-06-15T12:00:00Z"),
    disclaimer: MEDICAL_DISCLAIMER,
    period: { type: "custom", fromLocalDate: dates[0], toLocalDate: dates[1], days: 2, timezone: "UTC" },
    subject: { id: "a", fullName: "Ram Shrestha" },
    requestedBy: { id: "b", role: "primary" },
    tasks: math.summariseTasks(occurrences),
    checkIns: { ...math.summariseCheckIns(checkIns), trends: null },
    activityAlerts: [],
    dailyBreakdown: math.buildDailyBreakdown(dates, occurrences, checkIns),
    records: {
      occurrences: occurrences.map((item) => ({
        localDate: item.localDate,
        title: item.snapshot.title,
        category: item.snapshot.category,
        state: item.state,
        note: item.completion?.note,
        timing: item.completion?.timing,
      })),
      checkIns: checkIns.map((item) => ({
        localDate: item.localDate,
        state: item.state,
        ...(item.answers || {}),
      })),
    },
  };
}

test("CSV export contains the summary, the daily rows and the raw records", () => {
  const csv = renderCsv(sampleReport());

  assert.match(csv, /SUMMARY/);
  assert.match(csv, /DAILY SUMMARY/);
  assert.match(csv, /TASK RECORDS/);
  assert.match(csv, /CHECK-IN RECORDS/);
  assert.match(csv, /Ram Shrestha/);
  assert.match(csv, /not a medical assessment/);
});

test("CSV neutralises spreadsheet formula injection", () => {
  // A task titled "=1+1" would otherwise execute when the file is opened in
  // Excel or Sheets.
  assert.equal(escapeCell("=cmd|'/c calc'"), "'=cmd|'/c calc'");
  assert.equal(escapeCell("+1234"), "'+1234");
  assert.equal(escapeCell("-1+1"), "'-1+1");
  assert.equal(escapeCell("@SUM(A1)"), "'@SUM(A1)");
  // Ordinary text is untouched.
  assert.equal(escapeCell("Take tablet"), "Take tablet");
});

test("CSV escapes quotes, commas and newlines correctly", () => {
  assert.equal(escapeCell('He said "hi", loudly'), '"He said ""hi"", loudly"');
  assert.equal(escapeCell("line1\nline2"), '"line1\nline2"');
});

test("a withheld note is marked, not silently blanked", () => {
  // An analyst must be able to tell "no note" apart from "not shared with you".
  const report = sampleReport();
  report.records.occurrences[0] = {
    ...report.records.occurrences[0],
    note: undefined,
    noteWithheld: true,
  };

  assert.match(renderCsv(report), /\[not shared\]/);
});

test("PDF export produces a valid document", async () => {
  const buffer = await renderPdf(sampleReport());

  assert.ok(Buffer.isBuffer(buffer));
  assert.ok(buffer.length > 1000);
  // A real PDF, not an error page or an empty file.
  assert.equal(buffer.slice(0, 5).toString(), "%PDF-");
  assert.match(buffer.slice(-1024).toString("latin1"), /%%EOF/);
});

test("the PDF renders with no check-in data at all", async () => {
  // A brand-new care receiver has an empty report; it must not crash.
  const report = sampleReport();
  report.checkIns = { ...math.summariseCheckIns([]), trends: null };
  report.records.checkIns = [];
  report.dailyBreakdown = [];
  report.records.occurrences = [];
  report.tasks = math.summariseTasks([]);

  const buffer = await renderPdf(report);
  assert.equal(buffer.slice(0, 5).toString(), "%PDF-");
});

test("the medical disclaimer is a fixed string, not optional decoration", () => {
  assert.match(MEDICAL_DISCLAIMER, /not a medical assessment, diagnosis, or clinical advice/);
  assert.match(renderCsv(sampleReport()), /not a medical assessment/);
});
