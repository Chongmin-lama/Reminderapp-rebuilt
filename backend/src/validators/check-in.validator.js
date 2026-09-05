const {
  addError,
  throwIfErrors,
  requirePlainBody,
  rejectUnknownKeys,
  isPlainObject,
  validateMinute,
  parsePositiveInteger,
} = require("./user.validator");
const { CHECK_IN_ANSWERS } = require("../models/check-in.model");
const { validateObjectId, validateLocalDate } = require("./task.validator");

const ANSWER_FIELDS = Object.keys(CHECK_IN_ANSWERS);

/**
 * Mood is required for the lightweight daily check-in. Other answer fields
 * remain supported for older clients and future richer check-in flows.
 */
function validateSubmitCheckIn(body) {
  const errors = {};
  requirePlainBody(body);

  rejectUnknownKeys(
    body,
    new Set([
      "answers",
      "reflection",
      "localDate",
      "clientMutationId",
      "clientRecordedAt",
      "sourceDeviceId",
    ]),
    errors,
  );

  let answers;
  if (!isPlainObject(body.answers)) {
    addError(errors, "answers", "Answer the check-in questions.");
  } else {
    rejectUnknownKeys(body.answers, new Set(ANSWER_FIELDS), errors, "answers");
    answers = {};

    for (const field of ANSWER_FIELDS) {
      const value = body.answers[field];
      const allowed = CHECK_IN_ANSWERS[field];

      if (value === undefined) {
        continue;
      }
      if (!allowed.includes(value)) {
        addError(
          errors,
          `answers.${field}`,
          `Choose one of: ${allowed.join(", ")}.`,
        );
        continue;
      }
      answers[field] = value;
    }

    if (answers.mood === undefined) {
      addError(errors, "answers.mood", "Choose your mood.");
    }
  }

  let reflection;
  if (body.reflection !== undefined) {
    if (!isPlainObject(body.reflection)) {
      addError(
        errors,
        "reflection",
        "Send an object with text and visibility.",
      );
    } else {
      rejectUnknownKeys(
        body.reflection,
        new Set(["text", "visibility"]),
        errors,
        "reflection",
      );

      const text = body.reflection.text;
      if (
        text !== undefined &&
        (typeof text !== "string" || text.length > 240)
      ) {
        addError(errors, "reflection.text", "Use 240 characters or fewer.");
      }

      const visibility = body.reflection.visibility || "private";
      if (!["private", "shared"].includes(visibility)) {
        addError(errors, "reflection.visibility", "Choose private or shared.");
      }

      reflection = {
        text: typeof text === "string" ? text.trim() : undefined,
        visibility,
      };
    }
  }

  const localDate = validateLocalDate(body.localDate, "localDate", errors, {
    required: false,
  });

  if (body.clientMutationId !== undefined) {
    if (
      typeof body.clientMutationId !== "string" ||
      !/^[A-Za-z0-9._-]{8,64}$/.test(body.clientMutationId)
    ) {
      addError(errors, "clientMutationId", "Use 8 to 64 safe characters.");
    }
  }

  let clientRecordedAt;
  if (body.clientRecordedAt !== undefined) {
    const parsed = new Date(body.clientRecordedAt);
    if (Number.isNaN(parsed.getTime())) {
      addError(errors, "clientRecordedAt", "Send a valid date and time.");
    } else {
      clientRecordedAt = parsed;
    }
  }

  const sourceDeviceId = validateObjectId(
    body.sourceDeviceId,
    "sourceDeviceId",
    errors,
    {
      required: false,
    },
  );

  throwIfErrors(errors);

  return {
    answers,
    reflection,
    localDate,
    clientMutationId: body.clientMutationId,
    clientRecordedAt,
    sourceDeviceId,
  };
}

function validateListCheckInsQuery(query) {
  const errors = {};

  const filters = {
    secondaryUserId: validateObjectId(
      query.secondaryUserId,
      "secondaryUserId",
      errors,
      {
        required: false,
      },
    ),
    fromLocalDate: validateLocalDate(
      query.fromLocalDate,
      "fromLocalDate",
      errors,
      {
        required: false,
      },
    ),
    toLocalDate: validateLocalDate(query.toLocalDate, "toLocalDate", errors, {
      required: false,
    }),
    limit: parsePositiveInteger(
      query.limit,
      30,
      { min: 1, max: 100, field: "limit" },
      errors,
    ),
    offset: parsePositiveInteger(
      query.offset,
      0,
      { min: 0, max: 100000, field: "offset" },
      errors,
    ),
  };

  if (query.state !== undefined) {
    if (
      !["scheduled", "submitted", "missed", "cancelled"].includes(query.state)
    ) {
      addError(errors, "state", "Choose a valid check-in status.");
    } else {
      filters.state = query.state;
    }
  }

  throwIfErrors(errors);
  return filters;
}

function validateUpdateSchedule(body) {
  const errors = {};
  requirePlainBody(body);

  rejectUnknownKeys(
    body,
    new Set([
      "timeMinute",
      "reminderLeadMinutes",
      "missedAfterMinutes",
      "missedAlertEnabled",
    ]),
    errors,
  );

  const result = {};

  if (body.timeMinute !== undefined) {
    result.timeMinute = validateMinute(body.timeMinute, "timeMinute", errors);
  }

  for (const [field, min, max] of [
    ["reminderLeadMinutes", 0, 720],
    ["missedAfterMinutes", 5, 1440],
  ]) {
    if (body[field] === undefined) continue;
    if (
      !Number.isInteger(body[field]) ||
      body[field] < min ||
      body[field] > max
    ) {
      addError(
        errors,
        field,
        `Enter a whole number between ${min} and ${max}.`,
      );
    } else {
      result[field] = body[field];
    }
  }

  if (body.missedAlertEnabled !== undefined) {
    if (typeof body.missedAlertEnabled !== "boolean") {
      addError(
        errors,
        "missedAlertEnabled",
        "This setting must be true or false.",
      );
    } else {
      result.missedAlertEnabled = body.missedAlertEnabled;
    }
  }

  if (!Object.keys(result).length) {
    addError(errors, "body", "Send at least one setting to change.");
  }

  throwIfErrors(errors);
  return result;
}

module.exports = {
  validateSubmitCheckIn,
  validateListCheckInsQuery,
  validateUpdateSchedule,
};
