const test = require("node:test");
const assert = require("node:assert/strict");

process.env.NODE_ENV = "test";
process.env.JWT_ACCESS_SECRET =
  "test-only-secret-that-is-longer-than-thirty-two-characters";

const notificationService = require("../src/services/notification.service");

function recipient(preferences) {
  return {
    role: "primary",
    status: "active",
    profile: { fullName: "Maya Shrestha", timezone: "Asia/Kathmandu" },
    notificationPreferences: preferences,
  };
}

/* ---------------------------- quiet hours ---------------------------- */

test("quiet hours are off by default", () => {
  assert.equal(notificationService.isWithinQuietHours({}, 180), false);
});

test("a same-day quiet window suppresses only inside its range", () => {
  const preferences = {
    quietHours: { enabled: true, startMinute: 540, endMinute: 720 },
  };

  assert.equal(notificationService.isWithinQuietHours(preferences, 600), true); // 10:00
  assert.equal(notificationService.isWithinQuietHours(preferences, 480), false); // 08:00
  assert.equal(notificationService.isWithinQuietHours(preferences, 720), false); // end is exclusive
});

test("an overnight quiet window wrapping past midnight works in both halves", () => {
  // 22:00 -> 07:00, the realistic setting for an elderly user.
  const preferences = {
    quietHours: { enabled: true, startMinute: 1320, endMinute: 420 },
  };

  assert.equal(notificationService.isWithinQuietHours(preferences, 1380), true); // 23:00
  assert.equal(notificationService.isWithinQuietHours(preferences, 120), true); // 02:00
  assert.equal(notificationService.isWithinQuietHours(preferences, 600), false); // 10:00
  assert.equal(notificationService.isWithinQuietHours(preferences, 420), false); // 07:00 exactly
});

/* -------------------------- delivery resolution -------------------------- */

test("the in-app record is always written even when push is disabled", () => {
  // Otherwise the notification list silently loses history.
  const delivery = notificationService.resolveDelivery(
    recipient({ channel: "email", missedCheckIns: true }),
    "missed_check_in",
  );

  assert.ok(delivery.channels.includes("in_app"));
  assert.ok(!delivery.channels.includes("push"));
  assert.ok(delivery.channels.includes("email"));
});

test("a disabled preference suppresses the notification entirely", () => {
  const delivery = notificationService.resolveDelivery(
    recipient({ missedCheckIns: false }),
    "missed_check_in",
  );

  assert.equal(delivery, null);
});

test("disabling one alert type does not disable the others", () => {
  const preferences = recipient({
    missedCheckIns: false,
    missedImportantTasks: true,
  });

  assert.equal(
    notificationService.resolveDelivery(preferences, "missed_check_in"),
    null,
  );
  assert.ok(notificationService.resolveDelivery(preferences, "missed_task"));
});

test("both channels are used when the preference asks for both", () => {
  const delivery = notificationService.resolveDelivery(
    recipient({ channel: "both", missedImportantTasks: true }),
    "missed_task",
  );

  assert.deepEqual(delivery.channels.sort(), ["email", "in_app", "push"]);
});

test("primary users receive outbound alerts by email and push by default", () => {
  const delivery = notificationService.resolveDelivery(
    recipient({ missedImportantTasks: true }),
    "missed_task",
  );

  assert.deepEqual(delivery.channels.sort(), ["email", "in_app", "push"]);
});

test("quiet hours defer outbound channels but still record in-app", () => {
  // 02:00 Kathmandu, inside a 22:00-07:00 quiet window.
  const now = new Date("2026-06-01T20:15:00Z");
  const delivery = notificationService.resolveDelivery(
    recipient({
      channel: "push",
      missedImportantTasks: true,
      quietHours: { enabled: true, startMinute: 1320, endMinute: 420 },
    }),
    "missed_task",
    { now },
  );

  assert.deepEqual(delivery.channels, ["in_app"]);
  assert.equal(delivery.deferredForQuietHours, true);
});

test("the dailySummary object preference is read from its enabled flag", () => {
  assert.equal(
    notificationService.resolveDelivery(
      recipient({ dailySummary: { enabled: false } }),
      "daily_summary",
    ),
    null,
  );

  assert.ok(
    notificationService.resolveDelivery(
      recipient({ dailySummary: { enabled: true } }),
      "daily_summary",
    ),
  );
});

test("a notification kind with no preference switch is always delivered", () => {
  // System messages must not be silenceable by a preference that does not
  // exist for them.
  const delivery = notificationService.resolveDelivery(recipient({}), "system");
  assert.ok(delivery.channels.includes("in_app"));
});

/* ----------------------------- push transport ----------------------------- */

const {
  isExpoPushToken,
} = require("../src/services/transports/expo-push.transport");

test("only well-formed Expo push tokens are accepted", () => {
  assert.equal(
    isExpoPushToken("ExponentPushToken[xxxxxxxxxxxxxxxxxxxxxx]"),
    true,
  );
  assert.equal(isExpoPushToken("ExpoPushToken[abc123]"), true);
  assert.equal(isExpoPushToken("not-a-token"), false);
  assert.equal(isExpoPushToken(""), false);
  assert.equal(isExpoPushToken(undefined), false);
});

test("the email transport reports an honest failure rather than a false success", async () => {
  const { spawnSync } = require("node:child_process");

  const node = process.execPath;
  const script = `
    const { sendEmail } = require(${JSON.stringify(
      require.resolve("../src/services/transports/email.transport.js"),
    )});
    sendEmail()
      .then(() => { process.stdout.write("resolved"); process.exit(0); })
      .catch((error) => {
        process.stdout.write(JSON.stringify({ code: error.code })); process.exit(0);
      });
  `;

  const result = spawnSync(node, ["-e", script], {
    env: { ...process.env, SMTP_HOST: "", SMTP_USER: "", SMTP_PASSWORD: "", SMTP_FROM: "" },
    encoding: "utf8",
  });

  const out = String(result.stdout || "").trim();
  if (out.startsWith("{")) {
    assert.equal(JSON.parse(out).code, "transport_not_configured");
  } else {
    assert.fail(`expected transport_not_configured, got shell output: ${out}`);
  }
});
