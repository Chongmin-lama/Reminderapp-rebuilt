const test = require("node:test");
const assert = require("node:assert/strict");

process.env.NODE_ENV = "test";
process.env.JWT_ACCESS_SECRET =
  "test-only-secret-that-is-longer-than-thirty-two-characters";

const {
  validateSubmitCheckIn,
  validateUpdateSchedule,
} = require("../src/validators/check-in.validator");

const COMPLETE_ANSWERS = {
  mood: "good",
  energy: "normal",
  sleep: "good",
  stress: "not_stressed",
  activities: "completed",
};

test("a complete check-in with all five answers is accepted", () => {
  const result = validateSubmitCheckIn({ answers: COMPLETE_ANSWERS });
  assert.deepEqual(result.answers, COMPLETE_ANSWERS);
});

test("mood is required while other answers may be omitted", () => {
  assert.deepEqual(
    validateSubmitCheckIn({ answers: { mood: "good" } }).answers,
    { mood: "good" },
  );

  for (const field of Object.keys(COMPLETE_ANSWERS)) {
    const answers = { ...COMPLETE_ANSWERS };
    delete answers[field];
    if (field === "mood") {
      assert.throws(
        () => validateSubmitCheckIn({ answers }),
        (error) => error.fieldErrors["answers.mood"] === "Choose your mood.",
      );
    } else {
      assert.doesNotThrow(() => validateSubmitCheckIn({ answers }));
    }
  }
});

test("answers outside the allowed scale are rejected", () => {
  assert.throws(
    () =>
      validateSubmitCheckIn({
        answers: { ...COMPLETE_ANSWERS, mood: "amazing" },
      }),
    (error) => /Choose one of/.test(error.fieldErrors["answers.mood"]),
  );
});

test("a reflection defaults to private when no visibility is given", () => {
  const result = validateSubmitCheckIn({
    answers: COMPLETE_ANSWERS,
    reflection: { text: "Quiet day." },
  });

  assert.equal(result.reflection.visibility, "private");
});

test("reflection visibility only accepts private or shared", () => {
  assert.throws(
    () =>
      validateSubmitCheckIn({
        answers: COMPLETE_ANSWERS,
        reflection: { text: "x", visibility: "public" },
      }),
    (error) =>
      error.fieldErrors["reflection.visibility"] ===
      "Choose private or shared.",
  );
});

test("a reflection is capped at 240 characters", () => {
  assert.throws(
    () =>
      validateSubmitCheckIn({
        answers: COMPLETE_ANSWERS,
        reflection: { text: "a".repeat(241) },
      }),
    (error) =>
      error.fieldErrors["reflection.text"] === "Use 240 characters or fewer.",
  );
});

test("unknown fields are rejected rather than silently ignored", () => {
  assert.throws(
    () =>
      validateSubmitCheckIn({
        answers: COMPLETE_ANSWERS,
        bloodPressure: "130/80",
      }),
    (error) => error.fieldErrors.bloodPressure === "This field is not allowed.",
  );

  assert.throws(
    () =>
      validateSubmitCheckIn({
        answers: { ...COMPLETE_ANSWERS, painLevel: 7 },
      }),
    (error) =>
      error.fieldErrors["answers.painLevel"] === "This field is not allowed.",
  );
});

test("a replayed offline mutation id must be a safe token", () => {
  assert.throws(
    () =>
      validateSubmitCheckIn({
        answers: COMPLETE_ANSWERS,
        clientMutationId: "../../etc",
      }),
    (error) =>
      error.fieldErrors.clientMutationId === "Use 8 to 64 safe characters.",
  );

  const ok = validateSubmitCheckIn({
    answers: COMPLETE_ANSWERS,
    clientMutationId: "a1b2c3d4e5f6",
  });
  assert.equal(ok.clientMutationId, "a1b2c3d4e5f6");
});

test("an impossible date is rejected", () => {
  assert.throws(
    () =>
      validateSubmitCheckIn({
        answers: COMPLETE_ANSWERS,
        localDate: "2026-02-30",
      }),
    (error) => error.fieldErrors.localDate === "That date does not exist.",
  );
});

/* --------------------------- schedule settings --------------------------- */

test("the missed threshold is bounded to a sensible range", () => {
  // Too small would alert on a slow morning; too large would defeat the point.
  assert.throws(
    () => validateUpdateSchedule({ missedAfterMinutes: 2 }),
    (error) => /between 5 and 1440/.test(error.fieldErrors.missedAfterMinutes),
  );

  assert.throws(
    () => validateUpdateSchedule({ missedAfterMinutes: 5000 }),
    (error) => /between 5 and 1440/.test(error.fieldErrors.missedAfterMinutes),
  );

  assert.equal(
    validateUpdateSchedule({ missedAfterMinutes: 90 }).missedAfterMinutes,
    90,
  );
});

test("an empty schedule update is rejected", () => {
  assert.throws(
    () => validateUpdateSchedule({}),
    (error) =>
      error.fieldErrors.body === "Send at least one setting to change.",
  );
});

test("the check-in time must be a valid minute of the day", () => {
  assert.throws(() => validateUpdateSchedule({ timeMinute: 1500 }), /invalid/i);
  assert.equal(validateUpdateSchedule({ timeMinute: 480 }).timeMinute, 480);
});
