const test = require("node:test");
const assert = require("node:assert/strict");

process.env.NODE_ENV = "test";
process.env.JWT_ACCESS_SECRET =
  "test-only-secret-that-is-longer-than-thirty-two-characters";

const {
  validateRegisterDevice,
  validateAccessibilityUpdate,
  BOOLEAN_SETTINGS,
} = require("../src/validators/device.validator");
const { ACCESSIBILITY_DEFAULTS } = require("../src/services/device.service");

/* ---------------------------- registration ---------------------------- */

test("a valid device registration is accepted", () => {
  const result = validateRegisterDevice({
    installationId: "inst-abc123def456",
    platform: "android",
    deviceName: "Ram's phone",
    appVersion: "1.0.0",
  });

  assert.equal(result.platform, "android");
  assert.equal(result.installationId, "inst-abc123def456");
});

test("an installation id must be a safe, non-trivial token", () => {
  for (const value of ["", "short", "../../etc/passwd", "has spaces", 12345]) {
    assert.throws(
      () => validateRegisterDevice({ installationId: value, platform: "android" }),
      (error) => error.fieldErrors.installationId === "Send a valid installation id.",
      `${value} should be rejected`
    );
  }
});

test("only android and ios are accepted platforms", () => {
  assert.throws(
    () => validateRegisterDevice({ installationId: "inst-abc123def456", platform: "windows" }),
    (error) => error.fieldErrors.platform === "Choose android or ios."
  );
});

test("a malformed push token is rejected rather than stored", () => {
  // Storing junk would produce a permanent delivery failure on every alert.
  assert.throws(
    () =>
      validateRegisterDevice({
        installationId: "inst-abc123def456",
        platform: "ios",
        expoPushToken: "not-a-real-token",
      }),
    (error) => error.fieldErrors.expoPushToken === "Send a valid Expo push token."
  );

  const ok = validateRegisterDevice({
    installationId: "inst-abc123def456",
    platform: "ios",
    expoPushToken: "ExponentPushToken[xxxxxxxxxxxxxxxxxxxxxx]",
  });
  assert.match(ok.expoPushToken, /^ExponentPushToken\[/);
});

/* --------------------------- accessibility --------------------------- */

test("every accessibility switch can be set", () => {
  for (const field of BOOLEAN_SETTINGS) {
    const result = validateAccessibilityUpdate({ [field]: true });
    assert.equal(result[field], true, `${field} should be settable`);
  }
});

test("a non-boolean switch value is rejected", () => {
  assert.throws(
    () => validateAccessibilityUpdate({ largeText: "yes" }),
    (error) => error.fieldErrors.largeText === "This setting must be true or false."
  );
});

test("reminder volume is limited to the four supported levels", () => {
  assert.equal(validateAccessibilityUpdate({ reminderVolume: "loud" }).reminderVolume, "loud");

  assert.throws(
    () => validateAccessibilityUpdate({ reminderVolume: "maximum" }),
    (error) => error.fieldErrors.reminderVolume === "Choose muted, low, medium or loud."
  );
});

test("unknown settings are rejected rather than silently dropped", () => {
  // A typo in a client build should fail loudly, not appear to succeed while
  // changing nothing.
  assert.throws(
    () => validateAccessibilityUpdate({ largeFont: true }),
    (error) => error.fieldErrors.largeFont === "This field is not allowed."
  );
});

test("an empty update is rejected", () => {
  assert.throws(
    () => validateAccessibilityUpdate({}),
    (error) => error.fieldErrors.body === "Send at least one setting to change."
  );
});

test("several settings can be changed in one request", () => {
  const result = validateAccessibilityUpdate({
    largeText: true,
    highContrast: true,
    reminderVolume: "loud",
  });

  assert.deepEqual(result, { largeText: true, highContrast: true, reminderVolume: "loud" });
});

/* ------------------------------ defaults ----------------------------- */

test("defaults are conservative: nothing is switched on without asking", () => {
  // Turning large text or high contrast on for someone who did not request it
  // would be as disruptive as ignoring the setting entirely.
  assert.equal(ACCESSIBILITY_DEFAULTS.largeText, false);
  assert.equal(ACCESSIBILITY_DEFAULTS.largeButtons, false);
  assert.equal(ACCESSIBILITY_DEFAULTS.highContrast, false);
  assert.equal(ACCESSIBILITY_DEFAULTS.simpleNavigation, false);

  // Vibration defaults ON: a reminder that cannot be heard should still be
  // felt, which is the safer default for the report's target users.
  assert.equal(ACCESSIBILITY_DEFAULTS.reminderVibration, true);
  assert.equal(ACCESSIBILITY_DEFAULTS.reminderVolume, "medium");
});

test("the default set covers every switch the client offers", () => {
  for (const field of BOOLEAN_SETTINGS) {
    assert.notEqual(
      ACCESSIBILITY_DEFAULTS[field],
      undefined,
      `${field} has no default, so it would arrive undefined on a new device`
    );
  }
});
