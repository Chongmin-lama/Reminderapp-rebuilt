const test = require("node:test");
const assert = require("node:assert/strict");

process.env.NODE_ENV = "test";
process.env.JWT_ACCESS_SECRET =
  "test-only-secret-that-is-longer-than-thirty-two-characters";

const content = require("../src/services/notification-content.service");

const KTM = "Asia/Kathmandu";
// 10:30 local in Kathmandu (UTC+5:45).
const TEN_THIRTY_LOCAL = new Date("2026-06-01T04:45:00Z");

test("a task reminder names the caregiver who set it", () => {
  // Survey: 60.6% said a named reminder would motivate them more than an
  // anonymous one; interviewees described it as personal communication.
  const message = content.taskReminder({
    caregiverName: "Maya Shrestha",
    taskTitle: "Water the plants",
    category: "household",
    dueAt: TEN_THIRTY_LOCAL,
    timezone: KTM,
    hidePreviews: false,
  });

  assert.match(message.safePreview, /Maya/);
  assert.match(message.safePreview, /10:30 AM/);
  assert.match(message.title, /Maya/);
});

test("a reminder uses the first name only, never the full identity", () => {
  const message = content.taskReminder({
    caregiverName: "Maya Shrestha",
    taskTitle: "Water the plants",
    category: "household",
    dueAt: TEN_THIRTY_LOCAL,
    timezone: KTM,
    hidePreviews: false,
  });

  assert.ok(!message.safePreview.includes("Shrestha"));
});

test("a medication task title never appears in a preview", () => {
  // A lock-screen preview is readable by anyone holding the phone, so the drug
  // name is generalised even when previews are not set to private.
  const message = content.taskReminder({
    caregiverName: "Maya",
    taskTitle: "Take Metformin 500mg",
    category: "medication",
    dueAt: TEN_THIRTY_LOCAL,
    timezone: KTM,
    hidePreviews: false,
  });

  assert.ok(!message.safePreview.includes("Metformin"));
  assert.ok(!message.title.includes("Metformin"));
  assert.match(message.safePreview, /a task/);
});

test("a caregiver alert names the exact task even for health categories", () => {
  const message = content.missedTask({
    secondaryName: "Ram",
    taskTitle: "Shower and change dressing",
    category: "personal_care",
    dueAt: TEN_THIRTY_LOCAL,
    timezone: KTM,
    hidePreviews: false,
  });

  assert.ok(message.safePreview.includes("dressing"));
});

test("a caregiver alert names a medication task exactly", () => {
  const message = content.missedTask({
    secondaryName: "Ram",
    taskTitle: "Take Metformin 500mg",
    category: "medication",
    dueAt: TEN_THIRTY_LOCAL,
    timezone: KTM,
    hidePreviews: false,
  });

  assert.ok(message.safePreview.includes("Metformin"));
  assert.ok(message.title.includes("missed a task"));
});

test("private preview mode reveals nothing at all", () => {
  const message = content.missedCheckIn({
    secondaryName: "Ram Bahadur",
    expectedAt: TEN_THIRTY_LOCAL,
    timezone: KTM,
    hidePreviews: true,
  });

  assert.ok(!message.safePreview.includes("Ram"));
  assert.ok(!message.title.includes("Ram"));
  assert.equal(message.title, "Careminder");
});

test("a missed check-in alert is factual, not alarming or diagnostic", () => {
  const message = content.missedCheckIn({
    secondaryName: "Ram Bahadur",
    expectedAt: TEN_THIRTY_LOCAL,
    timezone: KTM,
    hidePreviews: false,
  });

  assert.match(message.safePreview, /no check-in yet today/);
  // The report forbids medical framing: no emergency or health language.
  assert.ok(!/emergency|urgent|danger|ill|sick|health/i.test(message.safePreview));
});

test("an activity alert always carries the not-medical-advice disclaimer", () => {
  const message = content.activityAlert({
    secondaryName: "Ram",
    summary: "4 tasks were missed in the last 7 days.",
    hidePreviews: false,
  });

  assert.match(message.safePreview, /not medical advice/i);
});

test("the safety net throws if a reflection would leak into a preview", () => {
  // A bug that put private text in a preview should fail loudly in
  // development rather than leak quietly in production.
  const reflection = "I have been feeling very low and alone this week";

  assert.throws(
    () =>
      content.assertPreviewIsSafe(
        { title: "Check-in", safePreview: `Ram wrote: ${reflection}` },
        { reflection }
      ),
    /would leak private reflection content/
  );
});

test("the safety net passes a genuinely safe preview", () => {
  const result = content.assertPreviewIsSafe(
    { title: "Ram has not checked in", safePreview: "There is no check-in yet today." },
    { reflection: "I have been feeling very low" }
  );

  assert.equal(result.title, "Ram has not checked in");
});

test("times render correctly across the day", () => {
  assert.equal(content.formatMinute(0), "12:00 AM");
  assert.equal(content.formatMinute(480), "8:00 AM");
  assert.equal(content.formatMinute(630), "10:30 AM");
  assert.equal(content.formatMinute(720), "12:00 PM");
  assert.equal(content.formatMinute(1290), "9:30 PM");
});

test("a missing name degrades safely rather than printing undefined", () => {
  const message = content.checkInReminder({ caregiverName: undefined, hidePreviews: false });
  assert.ok(!message.safePreview.includes("undefined"));
  assert.match(message.safePreview, /Someone/);
});
