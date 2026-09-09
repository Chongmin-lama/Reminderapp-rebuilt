const mongoose = require("mongoose");
const {
  addError,
  throwIfErrors,
  requirePlainBody,
  rejectUnknownKeys,
  isPlainObject,
  normalizeTimezone,
  validateMinute,
  parsePositiveInteger,
} = require("./user.validator");
const { TASK_CATEGORIES } = require("../models/task.model");

const CATEGORY_SET = new Set(TASK_CATEGORIES);
const FREQUENCIES = new Set(["none", "daily", "weekly", "monthly"]);
const LOCAL_DATE = /^\d{4}-\d{2}-\d{2}$/;

function validateObjectId(value, field, errors, { required = true } = {}) {
  if (value === undefined || value === null || value === "") {
    if (required) addError(errors, field, "This field is required.");
    return undefined;
  }
  if (!mongoose.Types.ObjectId.isValid(value)) {
    addError(errors, field, "This value is not a valid id.");
    return undefined;
  }
  return String(value);
}

function validateLocalDate(value, field, errors, { required = true } = {}) {
  if (value === undefined) {
    if (required) addError(errors, field, "Choose a date.");
    return undefined;
  }
  if (typeof value !== "string" || !LOCAL_DATE.test(value)) {
    addError(errors, field, "Use the date format YYYY-MM-DD.");
    return undefined;
  }
  const [year, month, day] = value.split("-").map(Number);
  const probe = new Date(Date.UTC(year, month - 1, day));
  if (
    probe.getUTCFullYear() !== year ||
    probe.getUTCMonth() + 1 !== month ||
    probe.getUTCDate() !== day
  ) {
    addError(errors, field, "That date does not exist.");
    return undefined;
  }
  return value;
}

function validateRecurrence(value, errors) {
  if (value === undefined) return { frequency: "none", interval: 1 };
  if (!isPlainObject(value)) {
    addError(errors, "schedule.recurrence", "Send an object.");
    return undefined;
  }

  rejectUnknownKeys(
    value,
    new Set([
      "frequency",
      "interval",
      "weekdays",
      "monthDays",
      "untilLocalDate",
      "occurrenceCount",
      "monthOverflowPolicy",
    ]),
    errors,
    "schedule.recurrence",
  );

  const frequency = value.frequency || "none";
  if (!FREQUENCIES.has(frequency)) {
    addError(
      errors,
      "schedule.recurrence.frequency",
      "Choose once, daily, weekly or monthly.",
    );
  }

  const interval = value.interval === undefined ? 1 : value.interval;
  if (!Number.isInteger(interval) || interval < 1 || interval > 52) {
    addError(
      errors,
      "schedule.recurrence.interval",
      "Enter a whole number between 1 and 52.",
    );
  }

  let weekdays;
  if (value.weekdays !== undefined) {
    if (
      !Array.isArray(value.weekdays) ||
      !value.weekdays.length ||
      !value.weekdays.every(
        (day) => Number.isInteger(day) && day >= 1 && day <= 7,
      )
    ) {
      addError(
        errors,
        "schedule.recurrence.weekdays",
        "Choose at least one weekday (1 = Monday to 7 = Sunday).",
      );
    } else {
      weekdays = [...new Set(value.weekdays)].sort((a, b) => a - b);
    }
  }

  if (frequency === "weekly" && !weekdays) {
    // Falls back to the start date's weekday in the recurrence engine.
    weekdays = undefined;
  }

  let monthDays;
  if (value.monthDays !== undefined) {
    if (
      !Array.isArray(value.monthDays) ||
      !value.monthDays.length ||
      !value.monthDays.every(
        (day) => Number.isInteger(day) && day >= 1 && day <= 31,
      )
    ) {
      addError(
        errors,
        "schedule.recurrence.monthDays",
        "Choose at least one day of the month between 1 and 31.",
      );
    } else {
      monthDays = [...new Set(value.monthDays)].sort((a, b) => a - b);
    }
  }

  const untilLocalDate = validateLocalDate(
    value.untilLocalDate,
    "schedule.recurrence.untilLocalDate",
    errors,
    { required: false },
  );

  let occurrenceCount;
  if (value.occurrenceCount !== undefined) {
    if (!Number.isInteger(value.occurrenceCount) || value.occurrenceCount < 1) {
      addError(
        errors,
        "schedule.recurrence.occurrenceCount",
        "Enter a whole number of 1 or more.",
      );
    } else {
      occurrenceCount = value.occurrenceCount;
    }
  }

  const monthOverflowPolicy = value.monthOverflowPolicy;
  if (
    monthOverflowPolicy !== undefined &&
    !["skip", "last_day"].includes(monthOverflowPolicy)
  ) {
    addError(
      errors,
      "schedule.recurrence.monthOverflowPolicy",
      "Choose skip or last_day.",
    );
  }

  return {
    frequency,
    interval,
    weekdays,
    monthDays,
    untilLocalDate,
    occurrenceCount,
    monthOverflowPolicy,
  };
}

function validateCreateTask(body, defaultTimezone) {
  const errors = {};
  requirePlainBody(body);

  rejectUnknownKeys(
    body,
    new Set([
      "assignedToUserId",
      "title",
      "description",
      "category",
      "priority",
      "schedule",
      "requireCompletionImage",
      "reminderPolicy",
      "voiceAssetId",
    ]),
    errors,
  );

  const assignedToUserId = validateObjectId(
    body.assignedToUserId,
    "assignedToUserId",
    errors,
  );

  const title = typeof body.title === "string" ? body.title.trim() : "";
  if (!title || title.length > 120) {
    addError(errors, "title", "Enter a title of 1 to 120 characters.");
  }

  if (body.description !== undefined) {
    if (
      typeof body.description !== "string" ||
      body.description.length > 1000
    ) {
      addError(errors, "description", "Use 1000 characters or fewer.");
    }
  }

  const category = body.category === undefined ? "general" : body.category;
  if (!CATEGORY_SET.has(category)) {
    addError(
      errors,
      "category",
      `Choose one of: ${[...CATEGORY_SET].join(", ")}.`,
    );
  }

  const priority = body.priority === undefined ? "normal" : body.priority;
  if (!["normal", "high"].includes(priority)) {
    addError(errors, "priority", "Choose normal or high.");
  }

  let schedule;
  if (!isPlainObject(body.schedule)) {
    addError(errors, "schedule", "Send the task schedule.");
  } else {
    rejectUnknownKeys(
      body.schedule,
      new Set([
        "timezone",
        "startLocalDate",
        "startMinute",
        "dueOffsetMinutes",
        "recurrence",
      ]),
      errors,
      "schedule",
    );

    const dueOffsetMinutes =
      body.schedule.dueOffsetMinutes === undefined
        ? 0
        : body.schedule.dueOffsetMinutes;
    if (
      !Number.isInteger(dueOffsetMinutes) ||
      dueOffsetMinutes < 0 ||
      dueOffsetMinutes > 1439
    ) {
      addError(
        errors,
        "schedule.dueOffsetMinutes",
        "Enter a whole number of minutes between 0 and 1439.",
      );
    }

    schedule = {
      timezone: normalizeTimezone(
        body.schedule.timezone,
        errors,
        defaultTimezone,
      ),
      startLocalDate: validateLocalDate(
        body.schedule.startLocalDate,
        "schedule.startLocalDate",
        errors,
      ),
      startMinute: validateMinute(
        body.schedule.startMinute,
        "schedule.startMinute",
        errors,
      ),
      dueOffsetMinutes,
      revision: 1,
      recurrence: validateRecurrence(body.schedule.recurrence, errors),
    };
  }

  if (
    body.requireCompletionImage !== undefined &&
    typeof body.requireCompletionImage !== "boolean"
  ) {
    addError(
      errors,
      "requireCompletionImage",
      "This setting must be true or false.",
    );
  }

  // Optional voice reminder recorded during task creation. `null` is allowed as
  // an explicit "clear the recording" for edits; `undefined` means "leave it".
  let voiceAssetId;
  if (body.voiceAssetId !== undefined) {
    if (body.voiceAssetId === null) {
      voiceAssetId = null;
    } else {
      voiceAssetId = validateObjectId(body.voiceAssetId, "voiceAssetId", errors, {
        required: false,
      });
    }
  }

  throwIfErrors(errors);

  return {
    assignedToUserId,
    title,
    description: body.description,
    category,
    priority,
    schedule,
    requireCompletionImage: body.requireCompletionImage ?? false,
    reminderPolicy: body.reminderPolicy,
    voiceAssetId,
  };
}

function validateUpdateTask(body, defaultTimezone) {
  requirePlainBody(body);
  const input = validateCreateTask(
    { ...body, assignedToUserId: "000000000000000000000000" },
    defaultTimezone,
  );
  delete input.assignedToUserId;
  return input;
}

/**
 * Completion input. `outcome` distinguishes "done" from "could not do it",
 * because an honest "unable to complete" is useful care information and must
 * not be recorded as a silent miss.
 */
function validateCompleteOccurrence(body) {
  const errors = {};
  requirePlainBody(body);

  rejectUnknownKeys(
    body,
    new Set([
      "outcome",
      "note",
      "imageAssetId",
      "clientMutationId",
      "clientRecordedAt",
      "sourceDeviceId",
    ]),
    errors,
  );

  if (!["completed", "unable"].includes(body.outcome)) {
    addError(errors, "outcome", "Choose completed or unable.");
  }

  if (body.note !== undefined) {
    if (typeof body.note !== "string" || body.note.length > 200) {
      addError(errors, "note", "Use 200 characters or fewer.");
    }
  }

  const imageAssetId = validateObjectId(
    body.imageAssetId,
    "imageAssetId",
    errors,
    {
      required: false,
    },
  );
  const sourceDeviceId = validateObjectId(
    body.sourceDeviceId,
    "sourceDeviceId",
    errors,
    {
      required: false,
    },
  );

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

  throwIfErrors(errors);

  return {
    outcome: body.outcome,
    note: body.note?.trim() || undefined,
    imageAssetId,
    sourceDeviceId,
    clientMutationId: body.clientMutationId,
    clientRecordedAt,
  };
}

function validateSnooze(body) {
  const errors = {};
  requirePlainBody(body);
  rejectUnknownKeys(body, new Set(["minutes"]), errors);

  const minutes = body.minutes;
  if (!Number.isInteger(minutes) || minutes < 1 || minutes > 720) {
    addError(
      errors,
      "minutes",
      "Enter a whole number of minutes between 1 and 720.",
    );
  }

  throwIfErrors(errors);
  return { minutes };
}

function validateListOccurrencesQuery(query) {
  const errors = {};
  const filters = {
    assignedToUserId: validateObjectId(
      query.assignedToUserId,
      "assignedToUserId",
      errors,
      {
        required: false,
      },
    ),
    localDate: validateLocalDate(query.localDate, "localDate", errors, {
      required: false,
    }),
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
      100,
      { min: 1, max: 200, field: "limit" },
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
      !["scheduled", "completed", "unable", "missed", "cancelled"].includes(
        query.state,
      )
    ) {
      addError(errors, "state", "Choose a valid task status.");
    } else {
      filters.state = query.state;
    }
  }

  throwIfErrors(errors);
  return filters;
}

module.exports = {
  validateCreateTask,
  validateUpdateTask,
  validateCompleteOccurrence,
  validateSnooze,
  validateListOccurrencesQuery,
  validateObjectId,
  validateLocalDate,
};
