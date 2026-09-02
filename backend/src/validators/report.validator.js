const { addError, throwIfErrors } = require("./user.validator");
const { validateObjectId, validateLocalDate } = require("./task.validator");

const PERIODS = new Set(["daily", "weekly", "monthly", "custom"]);
const FORMATS = new Set(["json", "pdf", "csv"]);

function validateReportQuery(query) {
  const errors = {};

  const period = query.period || "weekly";
  if (!PERIODS.has(period)) {
    addError(errors, "period", "Choose daily, weekly, monthly or custom.");
  }

  const format = query.format || "json";
  if (!FORMATS.has(format)) {
    addError(errors, "format", "Choose json, pdf or csv.");
  }

  const input = {
    period,
    format,
    secondaryUserId: validateObjectId(query.secondaryUserId, "secondaryUserId", errors, {
      required: false,
    }),
    localDate: validateLocalDate(query.localDate, "localDate", errors, { required: false }),
    fromLocalDate: validateLocalDate(query.fromLocalDate, "fromLocalDate", errors, {
      required: false,
    }),
    toLocalDate: validateLocalDate(query.toLocalDate, "toLocalDate", errors, { required: false }),
  };

  if (period === "custom" && (!input.fromLocalDate || !input.toLocalDate)) {
    addError(errors, "fromLocalDate", "A custom report needs a start and end date.");
  }

  throwIfErrors(errors);
  return input;
}

module.exports = { validateReportQuery, PERIODS, FORMATS };
