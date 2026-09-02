const { LABELS } = require("../report-math");

/**
 * CSV export.
 *
 * The brief asks for "structured records suitable for analysis", so this emits
 * row-level data rather than the summary figures: one row per task occurrence
 * and one per check-in, which can be pivoted in Excel or loaded into R/Python.
 */

/**
 * Escapes a single cell.
 *
 * A value beginning with =, +, - or @ is prefixed with a single quote. Excel
 * and Sheets treat such a cell as a formula, so a task titled "=1+1" would
 * execute on open -- CSV injection. This is the standard mitigation.
 */
function escapeCell(value) {
  if (value === null || value === undefined) return "";

  let text = value instanceof Date ? value.toISOString() : String(value);

  if (/^[=+\-@\t\r]/.test(text)) {
    text = `'${text}`;
  }

  if (/[",\n\r]/.test(text)) {
    return `"${text.replace(/"/g, '""')}"`;
  }

  return text;
}

function toRow(values) {
  return values.map(escapeCell).join(",");
}

function label(group, value) {
  if (!value) return "";
  return LABELS[group]?.[value] || value;
}

/**
 * Task occurrence rows. Withheld notes are marked explicitly rather than left
 * blank, so an analyst can tell "no note" apart from "not shared with you".
 */
function taskRows(report) {
  const header = [
    "Date",
    "Task",
    "Category",
    "Priority",
    "Status",
    "Due at (UTC)",
    "Completed at (UTC)",
    "Timing",
    "Note",
  ];

  const rows = report.records.occurrences.map((record) =>
    toRow([
      record.localDate,
      record.title,
      record.category,
      record.priority,
      label("taskState", record.state),
      record.dueAt,
      record.completedAt,
      record.timing === "on_time" ? "On time" : record.timing === "late" ? "Late" : "",
      record.noteWithheld ? "[not shared]" : record.note,
    ])
  );

  return [toRow(header), ...rows].join("\n");
}

function checkInRows(report) {
  const header = [
    "Date",
    "Status",
    "Submitted at (UTC)",
    "Mood",
    "Energy",
    "Sleep",
    "Stress",
    "Daily activities",
    "Reflection",
  ];

  const rows = report.records.checkIns.map((record) =>
    toRow([
      record.localDate,
      record.state === "submitted" ? "Submitted" : record.state === "missed" ? "Missed" : "Pending",
      record.submittedAt,
      label("mood", record.mood),
      label("energy", record.energy),
      label("sleep", record.sleep),
      label("stress", record.stress),
      label("activities", record.activities),
      record.reflectionWithheld ? "[private]" : record.reflection,
    ])
  );

  return [toRow(header), ...rows].join("\n");
}

/** Day-level summary, the shape most useful for charting. */
function dailySummaryRows(report) {
  const header = [
    "Date",
    "Tasks total",
    "Completed",
    "Missed",
    "Unable to complete",
    "Pending",
    "Completion rate",
    "Check-in status",
    "Mood",
    "Sleep",
    "Stress",
  ];

  const rows = report.dailyBreakdown.map((day) =>
    toRow([
      day.localDate,
      day.tasks.total,
      day.tasks.completed,
      day.tasks.missed,
      day.tasks.unableToComplete,
      day.tasks.pending,
      day.tasks.completionRate === null ? "" : day.tasks.completionRate,
      day.checkIn.state,
      label("mood", day.checkIn.mood),
      label("sleep", day.checkIn.sleep),
      label("stress", day.checkIn.stress),
    ])
  );

  return [toRow(header), ...rows].join("\n");
}

/**
 * The full export. A single CSV file carrying three labelled sections, so the
 * caregiver downloads one file rather than three.
 */
function renderCsv(report) {
  const heading = [
    toRow(["Activity report"]),
    toRow(["Person", report.subject.fullName]),
    toRow(["Period", `${report.period.fromLocalDate} to ${report.period.toLocalDate}`]),
    toRow(["Timezone", report.period.timezone]),
    toRow(["Generated", report.generatedAt]),
    toRow(["Note", report.disclaimer]),
    "",
    toRow(["SUMMARY"]),
    toRow(["Tasks total", report.tasks.total]),
    toRow(["Completed", report.tasks.completed]),
    toRow(["Missed", report.tasks.missed]),
    toRow(["Unable to complete", report.tasks.unableToComplete]),
    toRow(["Pending", report.tasks.pending]),
    toRow([
      "Completion rate",
      report.tasks.completionRate === null ? "no data" : report.tasks.completionRate,
    ]),
    toRow(["Check-ins expected", report.checkIns.expected]),
    toRow(["Check-ins submitted", report.checkIns.submitted]),
    toRow(["Check-ins missed", report.checkIns.missed]),
    toRow(["Current streak (days)", report.checkIns.currentStreakDays]),
    "",
  ].join("\n");

  return [
    heading,
    toRow(["DAILY SUMMARY"]),
    dailySummaryRows(report),
    "",
    toRow(["TASK RECORDS"]),
    taskRows(report),
    "",
    toRow(["CHECK-IN RECORDS"]),
    checkInRows(report),
    "",
  ].join("\n");
}

function csvFilename(report) {
  const name = (report.subject.fullName || "report")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
  return `activity-report-${name}-${report.period.fromLocalDate}-to-${report.period.toLocalDate}.csv`;
}

module.exports = { renderCsv, csvFilename, escapeCell };
