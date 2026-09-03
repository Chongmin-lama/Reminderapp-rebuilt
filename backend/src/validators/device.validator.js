const {
  addError,
  throwIfErrors,
  requirePlainBody,
  rejectUnknownKeys,
} = require("./user.validator");

const VOLUMES = new Set(["muted", "low", "medium", "loud"]);

const BOOLEAN_SETTINGS = [
  "largeText",
  "largeButtons",
  "highContrast",
  "simpleNavigation",
  "reminderVibration",
  "voiceReminders",
];

function validateRegisterDevice(body) {
  const errors = {};
  requirePlainBody(body);

  rejectUnknownKeys(
    body,
    new Set([
      "installationId",
      "platform",
      "deviceName",
      "manufacturer",
      "modelName",
      "osName",
      "osVersion",
      "timezone",
      "appVersion",
      "expoPushToken",
    ]),
    errors,
  );

  if (
    typeof body.installationId !== "string" ||
    !/^[A-Za-z0-9._-]{8,128}$/.test(body.installationId)
  ) {
    addError(errors, "installationId", "Send a valid installation id.");
  }

  if (!["android", "ios"].includes(body.platform)) {
    addError(errors, "platform", "Choose android or ios.");
  }

  for (const [field, maxLength] of [
    ["deviceName", 80],
    ["manufacturer", 80],
    ["modelName", 80],
    ["osName", 40],
    ["osVersion", 40],
    ["timezone", 80],
    ["appVersion", 20],
  ]) {
    if (body[field] === undefined) continue;
    if (typeof body[field] !== "string" || body[field].length > maxLength) {
      addError(errors, field, `Use ${maxLength} characters or fewer.`);
    }
  }

  if (body.expoPushToken !== undefined) {
    if (
      typeof body.expoPushToken !== "string" ||
      !/^Expo(nent)?PushToken\[[^\]]{1,200}\]$/.test(body.expoPushToken)
    ) {
      addError(errors, "expoPushToken", "Send a valid Expo push token.");
    }
  }

  throwIfErrors(errors);

  return {
    installationId: body.installationId,
    platform: body.platform,
    deviceName: body.deviceName,
    manufacturer: body.manufacturer,
    modelName: body.modelName,
    osName: body.osName,
    osVersion: body.osVersion,
    timezone: body.timezone,
    appVersion: body.appVersion,
    expoPushToken: body.expoPushToken,
  };
}

function validateAccessibilityUpdate(body) {
  const errors = {};
  requirePlainBody(body);

  rejectUnknownKeys(
    body,
    new Set([...BOOLEAN_SETTINGS, "reminderVolume"]),
    errors,
  );

  const result = {};

  for (const field of BOOLEAN_SETTINGS) {
    if (body[field] === undefined) continue;
    if (typeof body[field] !== "boolean") {
      addError(errors, field, "This setting must be true or false.");
      continue;
    }
    result[field] = body[field];
  }

  if (body.reminderVolume !== undefined) {
    if (!VOLUMES.has(body.reminderVolume)) {
      addError(errors, "reminderVolume", "Choose muted, low, medium or loud.");
    } else {
      result.reminderVolume = body.reminderVolume;
    }
  }

  if (!Object.keys(result).length) {
    addError(errors, "body", "Send at least one setting to change.");
  }

  throwIfErrors(errors);
  return result;
}

function validateSecurityUpdate(body) {
  const errors = {};
  requirePlainBody(body);
  rejectUnknownKeys(body, new Set(["appLockEnabled"]), errors);

  if (typeof body.appLockEnabled !== "boolean") {
    addError(errors, "appLockEnabled", "This setting must be true or false.");
  }

  throwIfErrors(errors);
  return { appLockEnabled: body.appLockEnabled };
}

module.exports = {
  validateRegisterDevice,
  validateAccessibilityUpdate,
  validateSecurityUpdate,
  BOOLEAN_SETTINGS,
};
