const ApiError = require("../utils/api-error");
const { normalizeE164Phone } = require("../utils/normalization");

const USER_ROLES = ["admin", "primary", "secondary"];
const USER_STATUSES = [
  "active",
  "login_disabled",
  "suspended",
  "deletion_requested",
  "deleted",
];

function isPlainObject(value) {
  return (
    value !== null &&
    typeof value === "object" &&
    !Array.isArray(value) &&
    Object.getPrototypeOf(value) === Object.prototype
  );
}

function hasOwn(value, key) {
  return Object.prototype.hasOwnProperty.call(value, key);
}

function addError(errors, field, message) {
  if (!errors[field]) {
    errors[field] = message;
  }
}

function throwIfErrors(errors) {
  if (Object.keys(errors).length > 0) {
    throw new ApiError(
      400,
      "VALIDATION_ERROR",
      "Some fields are invalid.",
      errors
    );
  }
}

function rejectUnknownKeys(value, allowedKeys, errors, prefix = "") {
  for (const key of Object.keys(value)) {
    if (!allowedKeys.has(key)) {
      addError(
        errors,
        prefix ? `${prefix}.${key}` : key,
        "This field is not allowed."
      );
    }
  }
}

function normalizeFullName(value, errors) {
  if (typeof value !== "string") {
    addError(errors, "fullName", "Full name is required.");
    return undefined;
  }

  const normalized = value.trim().replace(/\s+/g, " ");

  if (normalized.length < 2 || normalized.length > 100) {
    addError(errors, "fullName", "Full name must contain 2 to 100 characters.");
  }

  return normalized;
}

function normalizePhone(value, errors, { required = false } = {}) {
  if (value === undefined || value === null || value === "") {
    if (required) {
      addError(errors, "phone", "Phone number is required.");
    }
    return undefined;
  }

  if (typeof value !== "string") {
    addError(errors, "phone", "Phone number must be text.");
    return undefined;
  }

  const normalized = normalizeE164Phone(value);

  if (!normalized) {
    addError(
      errors,
      "phone",
      "Use E.164 format, for example +9779812345678."
    );
  }

  return normalized;
}

function normalizeEmail(value, errors, { required = false } = {}) {
  if (value === undefined || value === null || value === "") {
    if (required) {
      addError(errors, "email", "Email address is required.");
    }
    return undefined;
  }

  if (typeof value !== "string") {
    addError(errors, "email", "Email address must be text.");
    return undefined;
  }

  const normalized = value.trim().toLowerCase();

  if (
    normalized.length > 254 ||
    !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalized)
  ) {
    addError(errors, "email", "Enter a valid email address.");
  }

  return normalized;
}

function normalizeUsername(value, errors, { required = false } = {}) {
  if (value === undefined || value === null || value === "") {
    if (required) {
      addError(errors, "username", "Username is required.");
    }
    return undefined;
  }

  if (typeof value !== "string") {
    addError(errors, "username", "Username must be text.");
    return undefined;
  }

  const normalized = value.trim().toLowerCase();

  if (!/^[a-z0-9][a-z0-9._-]{2,29}$/.test(normalized)) {
    addError(
      errors,
      "username",
      "Use 3 to 30 lowercase letters, numbers, dots, underscores, or hyphens."
    );
  }

  return normalized;
}

function validatePassword(value, errors, field = "password") {
  if (typeof value !== "string") {
    addError(errors, field, "Password is required.");
    return undefined;
  }

  const byteLength = Buffer.byteLength(value, "utf8");

  if (value.length < 8) {
    addError(errors, field, "Password must contain at least 8 characters.");
  } else if (!/[A-Za-z]/.test(value) || !/\d/.test(value)) {
    addError(errors, field, "Password must contain a letter and a number.");
  } else if (byteLength > 72) {
    addError(errors, field, "Password must not exceed 72 UTF-8 bytes.");
  }

  return value;
}

function normalizeTimezone(
  value,
  errors,
  defaultTimezone,
  { useDefault = true } = {}
) {
  const isMissing = value === undefined || value === null || value === "";
  if (isMissing && !useDefault) {
    addError(errors, "timezone", "Timezone cannot be empty.");
    return undefined;
  }

  const normalized = isMissing
    ? defaultTimezone
    : typeof value === "string"
      ? value.trim()
      : "";

  try {
    new Intl.DateTimeFormat("en-US", { timeZone: normalized }).format();
  } catch {
    addError(errors, "timezone", "Use a valid IANA timezone.");
  }

  return normalized;
}

function normalizeDateOfBirth(value, errors) {
  if (value === undefined || value === null || value === "") {
    return undefined;
  }

  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    addError(errors, "dateOfBirth", "Use date format YYYY-MM-DD.");
    return undefined;
  }

  const [year, month, day] = value.split("-").map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));

  if (
    date.getUTCFullYear() !== year ||
    date.getUTCMonth() !== month - 1 ||
    date.getUTCDate() !== day ||
    date > new Date()
  ) {
    addError(errors, "dateOfBirth", "Enter a valid date that is not in the future.");
  }

  return date;
}

function validateMinute(value, field, errors) {
  if (!Number.isInteger(value) || value < 0 || value > 1439) {
    addError(errors, field, "Use an integer from 0 to 1439.");
    return undefined;
  }

  return value;
}

function validateNotificationPreferences(value, errors) {
  if (value === undefined) {
    return undefined;
  }

  if (!isPlainObject(value)) {
    addError(
      errors,
      "notificationPreferences",
      "Notification preferences must be an object."
    );
    return undefined;
  }

  const allowedKeys = new Set([
    "missedImportantTasks",
    "incompleteTasks",
    "missedCheckIns",
    "patternAlerts",
    "channel",
    "quietHours",
    "dailySummary",
    "newLoginAlerts",
    "hidePrivateNotificationPreviews",
  ]);
  rejectUnknownKeys(value, allowedKeys, errors, "notificationPreferences");

  const result = {};
  if (Object.keys(value).length === 0) {
    addError(
      errors,
      "notificationPreferences",
      "Provide at least one notification preference."
    );
  }
  const booleanKeys = [
    "missedImportantTasks",
    "incompleteTasks",
    "missedCheckIns",
    "patternAlerts",
    "newLoginAlerts",
    "hidePrivateNotificationPreviews",
  ];

  for (const key of booleanKeys) {
    if (!hasOwn(value, key)) continue;
    if (typeof value[key] !== "boolean") {
      addError(
        errors,
        `notificationPreferences.${key}`,
        "Use true or false."
      );
    } else {
      result[key] = value[key];
    }
  }

  if (hasOwn(value, "channel")) {
    if (!["push", "email", "both"].includes(value.channel)) {
      addError(
        errors,
        "notificationPreferences.channel",
        "Use push, email, or both."
      );
    } else {
      result.channel = value.channel;
    }
  }

  for (const sectionName of ["quietHours", "dailySummary"]) {
    if (!hasOwn(value, sectionName)) continue;
    const section = value[sectionName];

    if (!isPlainObject(section)) {
      addError(
        errors,
        `notificationPreferences.${sectionName}`,
        "This value must be an object."
      );
      continue;
    }

    const minuteKeys =
      sectionName === "quietHours"
        ? ["startMinute", "endMinute"]
        : ["timeMinute"];
    rejectUnknownKeys(
      section,
      new Set(["enabled", ...minuteKeys]),
      errors,
      `notificationPreferences.${sectionName}`
    );
    result[sectionName] = {};

    if (Object.keys(section).length === 0) {
      addError(
        errors,
        `notificationPreferences.${sectionName}`,
        "Provide at least one setting."
      );
    }

    if (hasOwn(section, "enabled")) {
      if (typeof section.enabled !== "boolean") {
        addError(
          errors,
          `notificationPreferences.${sectionName}.enabled`,
          "Use true or false."
        );
      } else {
        result[sectionName].enabled = section.enabled;
      }
    }

    for (const minuteKey of minuteKeys) {
      if (hasOwn(section, minuteKey)) {
        const field = `notificationPreferences.${sectionName}.${minuteKey}`;
        const minute = validateMinute(section[minuteKey], field, errors);
        if (minute !== undefined) {
          result[sectionName][minuteKey] = minute;
        }
      }
    }
  }

  return result;
}

function requirePlainBody(body) {
  if (!isPlainObject(body)) {
    throw new ApiError(
      400,
      "VALIDATION_ERROR",
      "The request body must be a JSON object.",
      { body: "Send a JSON object." }
    );
  }
}

function validateCreatePrimaryUser(body, defaultTimezone) {
  requirePlainBody(body);

  const allowedKeys = new Set([
    "fullName",
    "phone",
    "email",
    "password",
    "timezone",
    "notificationPreferences",
  ]);
  const errors = {};
  rejectUnknownKeys(body, allowedKeys, errors);

  const result = {
    fullName: normalizeFullName(body.fullName, errors),
    password: validatePassword(body.password, errors),
    timezone: normalizeTimezone(body.timezone, errors, defaultTimezone),
    phone: normalizePhone(body.phone, errors, { required: true }),
    email: normalizeEmail(body.email, errors, { required: true }),
    notificationPreferences: validateNotificationPreferences(
      body.notificationPreferences,
      errors
    ),
  };

  throwIfErrors(errors);
  return result;
}

function validateUpdateUser(body, defaultTimezone) {
  requirePlainBody(body);

  const allowedKeys = new Set([
    "fullName",
    "phone",
    "email",
    "username",
    "timezone",
    "dateOfBirth",
    "notificationPreferences",
    "version",
  ]);
  const errors = {};
  const result = {};
  rejectUnknownKeys(body, allowedKeys, errors);

  if (Object.keys(body).length === 0) {
    addError(errors, "body", "Provide at least one field to update.");
  }

  if (hasOwn(body, "fullName")) {
    result.fullName = normalizeFullName(body.fullName, errors);
  }
  if (hasOwn(body, "phone")) {
    result.phone = normalizePhone(body.phone, errors);
  }
  if (hasOwn(body, "email")) {
    result.email = normalizeEmail(body.email, errors);
  }
  if (hasOwn(body, "username")) {
    result.username = normalizeUsername(body.username, errors);
  }
  if (hasOwn(body, "timezone")) {
    result.timezone = normalizeTimezone(
      body.timezone,
      errors,
      defaultTimezone,
      { useDefault: false }
    );
  }
  if (hasOwn(body, "dateOfBirth")) {
    result.dateOfBirth = normalizeDateOfBirth(body.dateOfBirth, errors);
  }
  if (hasOwn(body, "notificationPreferences")) {
    result.notificationPreferences = validateNotificationPreferences(
      body.notificationPreferences,
      errors
    );
  }
  if (hasOwn(body, "version")) {
    if (!Number.isInteger(body.version) || body.version < 0) {
      addError(errors, "version", "Version must be a non-negative integer.");
    } else {
      result.version = body.version;
    }
  }

  const effectiveFields = Object.keys(result).filter((key) => key !== "version");
  if (effectiveFields.length === 0 && Object.keys(errors).length === 0) {
    addError(errors, "body", "Provide at least one field to update.");
  }

  throwIfErrors(errors);
  return result;
}

function parsePositiveInteger(value, fallback, options, errors) {
  const { min, max, field } = options;

  // Without a field name the resulting error is keyed "undefined", which the
  // client cannot map to an input. Fail at the call site rather than shipping
  // an unattributable validation message.
  if (!field) {
    throw new Error("parsePositiveInteger requires options.field.");
  }

  if (value === undefined) return fallback;
  if (typeof value !== "string" || !/^\d+$/.test(value)) {
    addError(errors, field, `Use an integer from ${min} to ${max}.`);
    return fallback;
  }

  const parsed = Number(value);
  if (parsed < min || parsed > max) {
    addError(errors, field, `Use an integer from ${min} to ${max}.`);
  }
  return parsed;
}

function validateListUsersQuery(query) {
  const allowedKeys = new Set([
    "page",
    "limit",
    "q",
    "role",
    "status",
    "sortBy",
    "sortOrder",
    "includeDeleted",
  ]);
  const errors = {};
  rejectUnknownKeys(query, allowedKeys, errors);

  const result = {
    page: parsePositiveInteger(
      query.page,
      1,
      { min: 1, max: 1000000, field: "page" },
      errors
    ),
    limit: parsePositiveInteger(
      query.limit,
      20,
      { min: 1, max: 100, field: "limit" },
      errors
    ),
    q: typeof query.q === "string" ? query.q.trim() : "",
    role: query.role,
    status: query.status,
    sortBy: query.sortBy || "createdAt",
    sortOrder: query.sortOrder || "desc",
    includeDeleted: query.includeDeleted === "true",
  };

  if (result.q.length > 100) {
    addError(errors, "q", "Search text must not exceed 100 characters.");
  }
  if (result.role !== undefined && !USER_ROLES.includes(result.role)) {
    addError(errors, "role", "Use admin, primary, or secondary.");
  }
  if (result.status !== undefined && !USER_STATUSES.includes(result.status)) {
    addError(errors, "status", "Use a valid account status.");
  }
  if (!["createdAt", "updatedAt", "fullName"].includes(result.sortBy)) {
    addError(errors, "sortBy", "Use createdAt, updatedAt, or fullName.");
  }
  if (!["asc", "desc"].includes(result.sortOrder)) {
    addError(errors, "sortOrder", "Use asc or desc.");
  }
  if (
    query.includeDeleted !== undefined &&
    !["true", "false"].includes(query.includeDeleted)
  ) {
    addError(errors, "includeDeleted", "Use true or false.");
  }

  throwIfErrors(errors);
  return result;
}

module.exports = {
  validateCreatePrimaryUser,
  validateUpdateUser,
  validateListUsersQuery,
  // Shared primitives reused by the auth, care-connection and task validators.
  // Exported so validation rules (password strength, email shape, unknown-key
  // rejection) are defined exactly once across the whole API.
  addError,
  throwIfErrors,
  requirePlainBody,
  rejectUnknownKeys,
  isPlainObject,
  hasOwn,
  normalizeFullName,
  normalizePhone,
  normalizeEmail,
  normalizeUsername,
  normalizeTimezone,
  normalizeDateOfBirth,
  validatePassword,
  validateMinute,
  parsePositiveInteger,
};
