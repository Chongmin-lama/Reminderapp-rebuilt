const reportService = require("../services/report.service");
const { renderPdf, pdfFilename } = require("../services/export/pdf.exporter");
const { renderCsv, csvFilename } = require("../services/export/csv.exporter");
const { validateReportQuery } = require("../validators/report.validator");

/**
 * One endpoint serves all three formats from the SAME report object, so a PDF,
 * a CSV and the on-screen figures can never disagree with each other.
 */
async function getReport(req, res) {
  const input = validateReportQuery(req.query);
  const context = { requestId: req.id, ip: req.ip };

  const report = await reportService.buildReport(input, req.auth, context);

  if (input.format === "pdf") {
    // Rendered to a Buffer first: a failure here returns a JSON error rather
    // than a truncated download the browser has already started saving.
    const buffer = await renderPdf(report);

    res.set("content-type", "application/pdf");
    res.set("content-length", String(buffer.length));
    res.set("content-disposition", `attachment; filename="${pdfFilename(report)}"`);
    res.set("cache-control", "private, no-store");
    return res.send(buffer);
  }

  if (input.format === "csv") {
    const csv = renderCsv(report);

    res.set("content-type", "text/csv; charset=utf-8");
    res.set("content-disposition", `attachment; filename="${csvFilename(report)}"`);
    res.set("cache-control", "private, no-store");
    // Excel needs a BOM to read UTF-8 correctly; without it accented names in
    // a care receiver's details render as mojibake.
    return res.send("\uFEFF" + csv);
  }

  return res.json({ data: { report } });
}

module.exports = { getReport };
