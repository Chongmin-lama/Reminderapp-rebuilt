const PDFDocument = require("pdfkit");
const { LABELS } = require("../report-math");

/**
 * PDF export.
 *
 * Rendered with pdfkit rather than HTML-to-PDF so no browser engine is needed
 * on the server, which keeps the AWS deployment simple.
 *
 * The medical disclaimer appears on the FIRST page, not buried in a footer.
 * The brief requires these to be clearly labelled as activity records and not
 * medical diagnoses, and a caregiver forwarding page one to a family member
 * should not be able to detach that context.
 */

const COLOURS = {
  navy: "#123F4A",
  text: "#1F2933",
  muted: "#687572",
  line: "#D8E0E3",
  good: "#2E7D5B",
  bad: "#B4423A",
  panel: "#F2F7F8",
};

const MARGIN = 50;

function formatPercent(value) {
  if (value === null || value === undefined) return "No data";
  return `${Math.round(value * 100)}%`;
}

function formatDateTime(value) {
  if (!value) return "";
  return new Date(value).toISOString().replace("T", " ").slice(0, 16) + " UTC";
}

function label(group, value) {
  if (!value) return "-";
  return LABELS[group]?.[value] || value;
}

function directionText(trend) {
  if (!trend || trend.direction === "not_enough_data") return "Not enough data";
  if (trend.direction === "steady") return "About the same";
  return trend.direction === "up" ? "Higher than earlier" : "Lower than earlier";
}

/* ------------------------------ drawing parts ----------------------------- */

function drawHeader(doc, report) {
  doc.fillColor(COLOURS.navy).fontSize(20).font("Helvetica-Bold");
  doc.text("Activity Report", MARGIN, MARGIN);

  doc.moveDown(0.3);
  doc.fillColor(COLOURS.text).fontSize(13).font("Helvetica");
  doc.text(report.subject.fullName || "Care receiver");

  doc.fillColor(COLOURS.muted).fontSize(10);
  doc.text(
    `${report.period.fromLocalDate} to ${report.period.toLocalDate}  ` +
      `(${report.period.days} day${report.period.days === 1 ? "" : "s"}, ${report.period.timezone})`
  );
  doc.text(`Generated ${formatDateTime(report.generatedAt)}`);

  doc.moveDown(0.8);
  const y = doc.y;
  doc.moveTo(MARGIN, y).lineTo(doc.page.width - MARGIN, y).strokeColor(COLOURS.line).stroke();
  doc.moveDown(0.8);
}

/** The disclaimer panel. Placed before any data, on page one. */
function drawDisclaimer(doc, report) {
  const width = doc.page.width - MARGIN * 2;
  const top = doc.y;
  const height = 44;

  doc.roundedRect(MARGIN, top, width, height, 6).fillColor(COLOURS.panel).fill();
  doc
    .fillColor(COLOURS.navy)
    .fontSize(9)
    .font("Helvetica-Bold")
    .text("IMPORTANT", MARGIN + 12, top + 9);
  doc
    .fillColor(COLOURS.text)
    .fontSize(9)
    .font("Helvetica")
    .text(report.disclaimer, MARGIN + 12, top + 22, { width: width - 24 });

  doc.y = top + height + 18;
}

function drawStatGrid(doc, entries) {
  const width = doc.page.width - MARGIN * 2;
  const columns = 4;
  const cellWidth = width / columns;
  const rows = Math.ceil(entries.length / columns);
  const top = doc.y;

  entries.forEach((entry, index) => {
    const column = index % columns;
    const row = Math.floor(index / columns);
    const x = MARGIN + column * cellWidth;
    const y = top + row * 46;

    doc
      .fillColor(entry.tone === "bad" ? COLOURS.bad : entry.tone === "good" ? COLOURS.good : COLOURS.navy)
      .fontSize(18)
      .font("Helvetica-Bold")
      .text(String(entry.value), x, y, { width: cellWidth - 10 });

    doc
      .fillColor(COLOURS.muted)
      .fontSize(8.5)
      .font("Helvetica")
      .text(entry.label.toUpperCase(), x, y + 22, { width: cellWidth - 10 });
  });

  doc.y = top + rows * 46 + 10;
}

function drawSectionTitle(doc, title) {
  if (doc.y > doc.page.height - 140) doc.addPage();

  doc.moveDown(0.5);
  doc.fillColor(COLOURS.navy).fontSize(12).font("Helvetica-Bold").text(title, MARGIN, doc.y);
  doc.moveDown(0.4);
}

function drawTable(doc, columns, rows, { emptyMessage = "No records in this period." } = {}) {
  const width = doc.page.width - MARGIN * 2;
  const totalWeight = columns.reduce((sum, column) => sum + column.weight, 0);

  const drawHeadings = () => {
    let x = MARGIN;
    doc.fontSize(8.5).font("Helvetica-Bold").fillColor(COLOURS.muted);
    for (const column of columns) {
      const columnWidth = (column.weight / totalWeight) * width;
      doc.text(column.label.toUpperCase(), x, doc.y, { width: columnWidth - 6, continued: false });
      // Reset y for each cell in this row; pdfkit advances after each text call.
      doc.y -= doc.currentLineHeight();
      x += columnWidth;
    }
    doc.y += doc.currentLineHeight() + 4;
    doc.moveTo(MARGIN, doc.y).lineTo(MARGIN + width, doc.y).strokeColor(COLOURS.line).stroke();
    doc.y += 5;
  };

  drawHeadings();

  if (!rows.length) {
    doc.fontSize(9).font("Helvetica-Oblique").fillColor(COLOURS.muted);
    doc.text(emptyMessage, MARGIN, doc.y);
    doc.moveDown(0.6);
    return;
  }

  doc.fontSize(9).font("Helvetica").fillColor(COLOURS.text);

  for (const row of rows) {
    if (doc.y > doc.page.height - 70) {
      doc.addPage();
      doc.fontSize(8.5);
      drawHeadings();
      doc.fontSize(9).font("Helvetica").fillColor(COLOURS.text);
    }

    const rowTop = doc.y;
    let x = MARGIN;
    let maxHeight = 0;

    columns.forEach((column, index) => {
      const columnWidth = (column.weight / totalWeight) * width;
      const value = row[index] === null || row[index] === undefined ? "" : String(row[index]);

      doc.fillColor(column.tone === "muted" ? COLOURS.muted : COLOURS.text);
      doc.text(value, x, rowTop, { width: columnWidth - 6 });
      maxHeight = Math.max(maxHeight, doc.y - rowTop);
      doc.y = rowTop;
      x += columnWidth;
    });

    doc.y = rowTop + Math.max(maxHeight, 12) + 3;
  }

  doc.moveDown(0.4);
}

/* -------------------------------- renderer -------------------------------- */

/**
 * Renders the report and resolves to a Buffer.
 *
 * Buffered rather than streamed to the response so a rendering failure produces
 * a proper JSON error instead of a truncated file the browser has already begun
 * downloading.
 */
function renderPdf(report) {
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({ size: "A4", margin: MARGIN, bufferPages: true });
    const chunks = [];

    doc.on("data", (chunk) => chunks.push(chunk));
    doc.on("end", () => resolve(Buffer.concat(chunks)));
    doc.on("error", reject);

    try {
      drawHeader(doc, report);
      drawDisclaimer(doc, report);

      /* Task summary */
      drawSectionTitle(doc, "Tasks");
      drawStatGrid(doc, [
        { label: "Total", value: report.tasks.total },
        { label: "Completed", value: report.tasks.completed, tone: "good" },
        { label: "Missed", value: report.tasks.missed, tone: report.tasks.missed ? "bad" : undefined },
        { label: "Completion rate", value: formatPercent(report.tasks.completionRate) },
        { label: "Unable to complete", value: report.tasks.unableToComplete },
        { label: "Still pending", value: report.tasks.pending },
        { label: "On time", value: report.tasks.onTime },
        { label: "Late", value: report.tasks.late },
      ]);

      /* Check-in summary */
      drawSectionTitle(doc, "Daily check-ins");
      drawStatGrid(doc, [
        { label: "Expected", value: report.checkIns.expected },
        { label: "Submitted", value: report.checkIns.submitted, tone: "good" },
        {
          label: "Missed",
          value: report.checkIns.missed,
          tone: report.checkIns.missed ? "bad" : undefined,
        },
        { label: "Current streak", value: `${report.checkIns.currentStreakDays} d` },
      ]);

      /* Wellbeing trends */
      if (report.checkIns.trends) {
        drawSectionTitle(doc, "Wellbeing trends");
        doc.fontSize(9).font("Helvetica").fillColor(COLOURS.muted);
        doc.text(
          "Averages of the person's own self-reported answers. Higher is better for mood, " +
            "sleep and energy. For stress, higher means more stress.",
          MARGIN,
          doc.y,
          { width: doc.page.width - MARGIN * 2 }
        );
        doc.moveDown(0.5);

        drawTable(
          doc,
          [
            { label: "Measure", weight: 2 },
            { label: "Average", weight: 1 },
            { label: "Scale", weight: 1 },
            { label: "Compared with earlier", weight: 2 },
          ],
          [
            [
              "Mood",
              report.checkIns.averages.mood ?? "No data",
              `1-${report.checkIns.scaleMax.mood}`,
              directionText(report.checkIns.trends.mood),
            ],
            [
              "Sleep",
              report.checkIns.averages.sleep ?? "No data",
              `1-${report.checkIns.scaleMax.sleep}`,
              directionText(report.checkIns.trends.sleep),
            ],
            [
              "Energy",
              report.checkIns.averages.energy ?? "No data",
              `1-${report.checkIns.scaleMax.energy}`,
              directionText(report.checkIns.trends.energy),
            ],
            [
              "Stress level",
              report.checkIns.averages.stressLevel ?? "No data",
              `1-${report.checkIns.scaleMax.stressLevel}`,
              directionText(report.checkIns.trends.stressLevel),
            ],
          ]
        );
      }

      /* Activity alerts */
      if (report.activityAlerts.length) {
        drawSectionTitle(doc, "Activity pattern alerts");
        drawTable(
          doc,
          [
            { label: "Raised", weight: 1 },
            { label: "Pattern", weight: 4 },
          ],
          report.activityAlerts.map((alert) => [
            String(alert.createdAt).slice(0, 10),
            `${alert.summary} ${alert.disclaimer}`,
          ])
        );
      }

      /* Daily breakdown */
      drawSectionTitle(doc, "Day by day");
      drawTable(
        doc,
        [
          { label: "Date", weight: 1.4 },
          { label: "Done", weight: 0.7 },
          { label: "Missed", weight: 0.8 },
          { label: "Pending", weight: 0.9 },
          { label: "Check-in", weight: 1.2 },
          { label: "Mood", weight: 1.2 },
        ],
        report.dailyBreakdown.map((day) => [
          day.localDate,
          day.tasks.completed,
          day.tasks.missed,
          day.tasks.pending,
          day.checkIn.state === "submitted"
            ? "Done"
            : day.checkIn.state === "missed"
              ? "Missed"
              : "-",
          label("mood", day.checkIn.mood),
        ])
      );

      /* Task records */
      drawSectionTitle(doc, "Task records");
      drawTable(
        doc,
        [
          { label: "Date", weight: 1.2 },
          { label: "Task", weight: 3 },
          { label: "Status", weight: 1.3 },
          { label: "Timing", weight: 1 },
        ],
        report.records.occurrences.map((record) => [
          record.localDate,
          record.title || "",
          label("taskState", record.state),
          record.timing === "on_time" ? "On time" : record.timing === "late" ? "Late" : "",
        ])
      );

      /* Page numbers and a repeated footer note. */
      const range = doc.bufferedPageRange();
      for (let index = 0; index < range.count; index += 1) {
        doc.switchToPage(range.start + index);
        doc
          .fontSize(7.5)
          .font("Helvetica")
          .fillColor(COLOURS.muted)
          .text(
            `Activity record, not a medical assessment.    Page ${index + 1} of ${range.count}`,
            MARGIN,
            doc.page.height - 35,
            { width: doc.page.width - MARGIN * 2, align: "center" }
          );
      }

      doc.end();
    } catch (error) {
      reject(error);
    }
  });
}

function pdfFilename(report) {
  const name = (report.subject.fullName || "report")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
  return `activity-report-${name}-${report.period.fromLocalDate}-to-${report.period.toLocalDate}.pdf`;
}

module.exports = { renderPdf, pdfFilename };
