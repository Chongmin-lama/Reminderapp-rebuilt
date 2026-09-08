const test = require("node:test");
const assert = require("node:assert/strict");

process.env.NODE_ENV = "test";
process.env.JWT_ACCESS_SECRET =
  "test-only-secret-that-is-longer-than-thirty-two-characters";

const {
  PEOPLE,
  TASK_TEMPLATES,
  REFLECTIONS,
  createRandom,
  answersForDay,
} = require("../database/seeds/seed-data");
const { CHECK_IN_ANSWERS } = require("../src/models/check-in.model");
const { TASK_CATEGORIES } = require("../src/models/task.model");

/**
 * The seed script cannot run without MongoDB, but its configuration can drift
 * silently (a renamed key, a category typo, a supporter pointing at a caregiver
 * who was removed). These tests catch that at `npm test`.
 */

const primaryKeys = new Set(PEOPLE.primaries.map((person) => person.key));
const secondaryKeys = new Set(PEOPLE.secondaries.map((person) => person.key));

test("every care receiver points at a caregiver that exists", () => {
  for (const person of PEOPLE.secondaries) {
    assert.ok(
      primaryKeys.has(person.ownerKey),
      `${person.key} has owner "${person.ownerKey}" which is not a seeded caregiver`,
    );
  }
});

test("every additional caregiver exists and is not the owner", () => {
  for (const person of PEOPLE.secondaries) {
    for (const supporterKey of person.supporterKeys) {
      assert.ok(
        primaryKeys.has(supporterKey),
        `${person.key} lists supporter "${supporterKey}" which is not a seeded caregiver`,
      );
      assert.notEqual(
        supporterKey,
        person.ownerKey,
        "the owner must not also be listed as a supporter",
      );
    }
  }
});

test("the dataset demonstrates multi-caregiver collaboration", () => {
  // Research gap 2. If this is ever reduced to zero the seed stops evidencing
  // the collaborative claim the project is built on.
  const withSupporters = PEOPLE.secondaries.filter(
    (person) => person.supporterKeys.length > 0,
  );
  assert.ok(
    withSupporters.length >= 1,
    "at least one care receiver needs a second caregiver",
  );
});

test("the dataset contains an unrelated caregiver for isolation testing", () => {
  // Acceptance test 21 needs a caregiver who must NOT see another's data.
  const owners = new Set(PEOPLE.secondaries.map((person) => person.ownerKey));
  assert.ok(owners.size >= 2, "seed needs at least two separate care networks");
});

test("logins are unique across the whole dataset", () => {
  const phones = PEOPLE.primaries.map((person) => person.phone);
  const usernames = PEOPLE.secondaries.map((person) => person.username);
  const emails = [
    PEOPLE.admin.email,
    ...PEOPLE.primaries.map((person) => person.email),
  ];

  assert.equal(
    new Set(phones).size,
    phones.length,
    "duplicate caregiver phone",
  );
  assert.equal(
    new Set(usernames).size,
    usernames.length,
    "duplicate care receiver username",
  );
  assert.equal(new Set(emails).size, emails.length, "duplicate email");
});

test("every care receiver has tasks, and every task category is valid", () => {
  for (const person of PEOPLE.secondaries) {
    const templates = TASK_TEMPLATES[person.key];
    assert.ok(templates?.length, `${person.key} has no seeded tasks`);

    for (const template of templates) {
      assert.ok(
        TASK_CATEGORIES.includes(template.category),
        `"${template.title}" uses unknown category "${template.category}"`,
      );
      assert.ok(
        Number.isInteger(template.startMinute) &&
          template.startMinute >= 0 &&
          template.startMinute <= 1439,
        `"${template.title}" has an invalid start minute`,
      );
      assert.ok(
        ["none", "daily", "weekly", "monthly"].includes(
          template.recurrence.frequency,
        ),
        `"${template.title}" has an invalid recurrence frequency`,
      );
    }
  }
});

test("the dataset covers medication tracking, the requested survey feature", () => {
  const categories = new Set(
    Object.values(TASK_TEMPLATES)
      .flat()
      .map((template) => template.category),
  );

  assert.ok(
    categories.has("medication"),
    "medication tracking must be demonstrated",
  );
  // Breadth matters: a single-category demo cannot show the category filters.
  assert.ok(categories.size >= 4, "seed should cover several task categories");
});

test("reflections include both private and shared examples", () => {
  // Acceptance tests 19 and 20 need at least one of each to be meaningful.
  const visibilities = new Set(REFLECTIONS.map((item) => item.visibility));
  assert.ok(visibilities.has("private"), "a private reflection is required");
  assert.ok(visibilities.has("shared"), "a shared reflection is required");
});

test("accessibility settings use only values the Device model accepts", () => {
  const allowedVolumes = new Set(["muted", "low", "medium", "loud"]);
  const allowedFlags = new Set([
    "reminderVibration",
    "voiceReminders",
    "reminderVolume",
  ]);

  for (const person of PEOPLE.secondaries) {
    for (const [key, value] of Object.entries(person.accessibility)) {
      assert.ok(
        allowedFlags.has(key),
        `unknown accessibility setting "${key}"`,
      );
      if (key === "reminderVolume") {
        assert.ok(
          allowedVolumes.has(value),
          `invalid reminder volume "${value}"`,
        );
      } else {
        assert.equal(typeof value, "boolean", `${key} must be a boolean`);
      }
    }
  }
});

test("at least one person is configured to trigger an activity alert", () => {
  // Otherwise the rule-based monitoring feature has nothing to show on a fresh
  // install and looks unimplemented.
  const declining = PEOPLE.secondaries.filter((person) => person.recentDecline);
  assert.ok(
    declining.length >= 1,
    "seed needs a person whose recent week declines",
  );
});

test("generated check-in answers are always valid enum values", () => {
  const random = createRandom(12345);

  for (let index = 0; index < 200; index += 1) {
    const answers = answersForDay(random, index % 2 === 0);

    for (const [field, allowed] of Object.entries(CHECK_IN_ANSWERS)) {
      assert.ok(
        allowed.includes(answers[field]),
        `generated ${field}="${answers[field]}" is not a valid value`,
      );
    }
  }
});

test("good and poor days produce recognisably different moods", () => {
  // The mood/sleep/stress trends in the weekly report must be coherent rather
  // than random noise, or the trend charts mean nothing.
  const random = createRandom(999);
  const lowMoods = new Set(["low", "very_low"]);

  let goodDayLows = 0;
  let poorDayLows = 0;

  for (let index = 0; index < 100; index += 1) {
    if (lowMoods.has(answersForDay(random, true).mood)) goodDayLows += 1;
    if (lowMoods.has(answersForDay(random, false).mood)) poorDayLows += 1;
  }

  assert.equal(goodDayLows, 0, "a good day should never produce a low mood");
  assert.ok(poorDayLows > 40, "poor days should mostly produce low moods");
});

test("the generator is deterministic so the demo is identical everywhere", () => {
  const first = createRandom(42);
  const second = createRandom(42);

  for (let index = 0; index < 50; index += 1) {
    assert.equal(first(), second());
  }
});

test("no real participant contact details appear in the seed", () => {
  // The Investigation Report's Appendix Table 3 lists real respondent emails.
  // They must never reach the codebase.
  const serialised = JSON.stringify({ PEOPLE, TASK_TEMPLATES, REFLECTIONS });
  const realDomains = [
    "@gmail.com",
    "@outlook.com",
    "@yahoo.com",
    "@hotmail.com",
  ];

  for (const domain of realDomains) {
    assert.ok(
      !serialised.includes(domain),
      `seed data must not contain ${domain} addresses`,
    );
  }

  // Every seeded address is on the reserved .local test domain.
  const emails = [
    PEOPLE.admin.email,
    ...PEOPLE.primaries.map((person) => person.email),
  ];
  for (const email of emails) {
    assert.match(
      email,
      /@careminder\.local$/,
      `${email} should use the .local demo domain`,
    );
  }
});
