const {
  addError,
  throwIfErrors,
  requirePlainBody,
  rejectUnknownKeys,
  isPlainObject,
  normalizeFullName,
  normalizePhone,
  normalizeUsername,
  normalizeTimezone,
  normalizeDateOfBirth,
  validatePassword,
  validateMinute,
} = require("./user.validator");

const PERMISSION_KEYS = new Set([
  "manageCredentials",
  "manageTasks",
  "viewTaskStatus",
  "viewCompletionNotes",
  "viewCompletionImages",
  "viewCheckInSummary",
  "receiveMissedTaskAlerts",
  "receiveMissedCheckInAlerts",
  "sendSupportMessages",
  "allowAdditionalCaregivers",
]);

const ACCESSIBILITY_KEYS = new Set([
  "reminderVibration",
  "voiceReminders",
  "reminderVolume",
]);

const REMINDER_VOLUMES = new Set(["muted", "low", "medium", "loud"]);

function validateBooleanMap(value, allowedKeys, errors, prefix) {
  if (value === undefined) return undefined;
  if (!isPlainObject(value)) {
    addError(errors, prefix, "Send an object of settings.");
    return undefined;
  }

  rejectUnknownKeys(value, allowedKeys, errors, prefix);

  const result = {};
  for (const [key, entry] of Object.entries(value)) {
    if (!allowedKeys.has(key)) continue;

    if (key === "reminderVolume") {
      if (!REMINDER_VOLUMES.has(entry)) {
        addError(
          errors,
          `${prefix}.${key}`,
          "Choose muted, low, medium or loud.",
        );
      } else {
        result[key] = entry;
      }
      continue;
    }

    if (typeof entry !== "boolean") {
      addError(
        errors,
        `${prefix}.${key}`,
        "This setting must be true or false.",
      );
      continue;
    }
    result[key] = entry;
  }

  return Object.keys(result).length ? result : undefined;
}

function validateRelationshipLabel(value, errors) {
  if (typeof value !== "string" || !value.trim()) {
    addError(
      errors,
      "relationshipLabel",
      "Say how you are related, for example Mother or Client.",
    );
    return undefined;
  }
  const trimmed = value.trim();
  if (trimmed.length > 50) {
    addError(errors, "relationshipLabel", "Use 50 characters or fewer.");
    return undefined;
  }
  return trimmed;
}

/**
 * Creating a Secondary user AND the care relationship in one caregiver action.
 *
 * The Investigation Report's target users cannot reliably self-register, so the
 * Primary user provisions the account with a temporary password. The caregiver
 * chooses whether the Secondary user is then forced to set their own password
 * on first login (auth.mustChangePassword). It defaults to true so the
 * caregiver does not retain the credential.
 */
function validateCreateSecondaryUser(body, defaultTimezone) {
  const errors = {};
  requirePlainBody(body);

  rejectUnknownKeys(
    body,
    new Set([
      "fullName",
      "relationshipLabel",
      "phone",
      "dateOfBirth",
      "username",
      "temporaryPassword",
      "mustChangePassword",
      "timezone",
      "checkIn",
      "permissions",
      "accessibility",
    ]),
    errors,
  );

  const fullName = normalizeFullName(body.fullName, errors);
  const relationshipLabel = validateRelationshipLabel(
    body.relationshipLabel,
    errors,
  );
  const phone = normalizePhone(body.phone, errors, { required: false });
  const dateOfBirth = normalizeDateOfBirth(body.dateOfBirth, errors);
  const username = normalizeUsername(body.username, errors, { required: true });
  const temporaryPassword = validatePassword(
    body.temporaryPassword,
    errors,
    "temporaryPassword",
  );
  const timezone = normalizeTimezone(body.timezone, errors, defaultTimezone);

  let mustChangePassword = true;
  if (body.mustChangePassword !== undefined) {
    if (typeof body.mustChangePassword !== "boolean") {
      addError(errors, "mustChangePassword", "This setting must be true or false.");
    } else {
      mustChangePassword = body.mustChangePassword;
    }
  }

  let checkIn;
  if (body.checkIn !== undefined) {
    if (!isPlainObject(body.checkIn)) {
      addError(errors, "checkIn", "Send an object of check-in settings.");
    } else {
      rejectUnknownKeys(
        body.checkIn,
        new Set([
          "timeMinute",
          "reminderLeadMinutes",
          "missedAfterMinutes",
          "missedAlertEnabled",
        ]),
        errors,
        "checkIn",
      );

      checkIn = {
        timeMinute: validateMinute(
          body.checkIn.timeMinute,
          "checkIn.timeMinute",
          errors,
        ),
        reminderLeadMinutes: body.checkIn.reminderLeadMinutes,
        missedAfterMinutes: body.checkIn.missedAfterMinutes,
        missedAlertEnabled: body.checkIn.missedAlertEnabled,
      };

      for (const [field, min, max] of [
        ["reminderLeadMinutes", 0, 720],
        ["missedAfterMinutes", 5, 1440],
      ]) {
        const value = checkIn[field];
        if (value === undefined) continue;
        if (!Number.isInteger(value) || value < min || value > max) {
          addError(
            errors,
            `checkIn.${field}`,
            `Enter a whole number between ${min} and ${max}.`,
          );
        }
      }

      if (
        checkIn.missedAlertEnabled !== undefined &&
        typeof checkIn.missedAlertEnabled !== "boolean"
      ) {
        addError(
          errors,
          "checkIn.missedAlertEnabled",
          "This setting must be true or false.",
        );
      }
    }
  }

  const permissions = validateBooleanMap(
    body.permissions,
    PERMISSION_KEYS,
    errors,
    "permissions",
  );
  const accessibility = validateBooleanMap(
    body.accessibility,
    ACCESSIBILITY_KEYS,
    errors,
    "accessibility",
  );

  throwIfErrors(errors);

  return {
    fullName,
    relationshipLabel,
    phone,
    dateOfBirth,
    username,
    temporaryPassword,
    mustChangePassword,
    timezone,
    checkIn,
    permissions,
    accessibility,
  };
}

/**
 * Permission changes. The Secondary user may change ANY of their own sharing
 * permissions; a Primary user may not grant themselves more access, so the
 * service layer restricts who may call this.
 */
function validateUpdatePermissions(body) {
  const errors = {};
  requirePlainBody(body);
  rejectUnknownKeys(body, new Set(["permissions"]), errors);

  const permissions = validateBooleanMap(
    body.permissions,
    PERMISSION_KEYS,
    errors,
    "permissions",
  );

  if (!permissions) {
    addError(errors, "permissions", "Send at least one permission to change.");
  }

  throwIfErrors(errors);
  return { permissions };
}

function validateConnectionStatusChange(body) {
  const errors = {};
  requirePlainBody(body);
  rejectUnknownKeys(body, new Set(["status"]), errors);

  if (!["active", "paused", "revoked"].includes(body.status)) {
    addError(errors, "status", "Choose active, paused or revoked.");
  }

  throwIfErrors(errors);
  return { status: body.status };
}

module.exports = {
  validateCreateSecondaryUser,
  validateUpdatePermissions,
  validateConnectionStatusChange,
  PERMISSION_KEYS,
  ACCESSIBILITY_KEYS,
};
