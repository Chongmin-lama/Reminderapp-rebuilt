/**
 * Fictional demonstration dataset.
 *
 * IMPORTANT: every person here is invented. No real participant data from the
 * Investigation Report is used. The report's Appendix Table 3 lists real
 * respondent email addresses; those must never appear in the codebase, and are
 * deliberately absent here.
 *
 * The dataset is shaped to demonstrate the research gaps the project claims to
 * address, so a supervisor can open the app and see each one working:
 *
 *   Gap 1 (completion verification) -- completed occurrences carry a real
 *          completion record with timestamp, timing and notes.
 *   Gap 2 (collaborative care)      -- Thomas has TWO caregivers: his daughter
 *          as owner and his son as an additional supporter.
 *   Gap 3 (activity visibility)     -- 30 days of history so the dashboard and
 *          reports have real trends rather than a single day.
 *   Gap 4 (elderly usability)       -- accessibility settings are pre-set on
 *          Thomas's device so the effect is visible immediately.
 *   Gap 5 (privacy)                 -- reflections exist in both private and
 *          shared states, and one caregiver has reduced permissions.
 */

/** Deterministic PRNG so the demo dataset is identical on every machine. */
function createRandom(seed = 20260830) {
  let state = seed >>> 0;
  return function random() {
    state = (state * 1664525 + 1013904223) >>> 0;
    return state / 0x100000000;
  };
}

const PEOPLE = Object.freeze({
  admin: {
    fullName: "System Administrator",
    email: "admin@careminder.local",
    password: "AdminDemo123!",
  },

  primaries: [
    {
      key: "sarah",
      fullName: "Sarah Carter",
      phone: "+15550100001",
      email: "sarah.demo@careminder.local",
      password: "CareTaker123!",
      note: "Daughter caring for her elderly parents. The main demonstration account.",
    },
    {
      key: "michael",
      fullName: "Michael Carter",
      phone: "+15550100002",
      email: "michael.demo@careminder.local",
      password: "CareTaker123!",
      note: "Sarah's brother. Added as a SUPPORTER on Thomas, to show multi-caregiver care.",
    },
    {
      key: "olivia",
      fullName: "Olivia Reyes",
      phone: "+15550100003",
      email: "olivia.demo@careminder.local",
      password: "CareTaker123!",
      note: "Unrelated caregiver. Exists so cross-user isolation can be demonstrated.",
    },
  ],

  secondaries: [
    {
      key: "thomas",
      fullName: "Thomas Carter",
      username: "thomas.carter",
      password: "CareReceiver123!",
      dateOfBirth: "1946-04-12",
      relationshipLabel: "Father",
      ownerKey: "sarah",
      supporterKeys: ["michael"],
      checkInMinute: 480, // 08:00
      missedAfterMinutes: 60,
      // Highest-need profile: the accessibility settings the report calls for.
      accessibility: {
        reminderVibration: true,
        voiceReminders: true,
        reminderVolume: "loud",
      },
      reliability: 0.88,
    },
    {
      key: "emily",
      fullName: "Emily Carter",
      username: "emily.carter",
      password: "CareReceiver123!",
      dateOfBirth: "1950-09-02",
      relationshipLabel: "Mother",
      ownerKey: "sarah",
      supporterKeys: [],
      checkInMinute: 540, // 09:00
      missedAfterMinutes: 90,
      accessibility: { reminderVibration: true, reminderVolume: "medium" },
      reliability: 0.95,
    },
    {
      key: "grace",
      fullName: "Grace Reyes",
      username: "grace.reyes",
      password: "CareReceiver123!",
      dateOfBirth: "1953-01-25",
      relationshipLabel: "Mother",
      ownerKey: "olivia",
      supporterKeys: [],
      checkInMinute: 450, // 07:30
      missedAfterMinutes: 45,
      accessibility: { reminderVolume: "loud" },
      // Deliberately declines in the most recent week so the baseline-deviation
      // rule fires and an Activity Alert is visible on the dashboard.
      reliability: 0.9,
      recentDecline: true,
    },
  ],
});

/**
 * The label used for a SUPPORTER care relationship. The owner is recorded per
 * person above; this is the family label shown for additional caregivers
 * (research gap 2).
 */
const SUPPORTER_LABEL = Object.freeze({
  thomas: "Son",
});

/**
 * Task templates. Categories cover the full set the report specifies, including
 * medication tracking as a REMINDER feature (never a medical decision system).
 */
const TASK_TEMPLATES = Object.freeze({
  thomas: [
    {
      title: "Take morning blood pressure tablet",
      description: "One tablet with breakfast, with a full glass of water.",
      category: "medication",
      priority: "high",
      startMinute: 510, // 08:30
      dueOffsetMinutes: 60,
      recurrence: { frequency: "daily", interval: 1 },
      requireCompletionImage: false,
    },
    {
      title: "Morning walk around the block",
      description: "Fifteen minutes, or less if it is raining.",
      category: "exercise",
      priority: "normal",
      startMinute: 600, // 10:00
      dueOffsetMinutes: 180,
      // Monday to Friday.
      recurrence: {
        frequency: "weekly",
        interval: 1,
        weekdays: [1, 2, 3, 4, 5],
      },
    },
    {
      title: "Take evening tablet",
      category: "medication",
      priority: "high",
      startMinute: 1200, // 20:00
      dueOffsetMinutes: 60,
      recurrence: { frequency: "daily", interval: 1 },
    },
    {
      title: "Doctor's appointment",
      description: "Regular check-up. Michael will drive.",
      category: "appointment",
      priority: "high",
      startMinute: 660, // 11:00
      dueOffsetMinutes: 120,
      recurrence: { frequency: "monthly", interval: 1, monthDays: [15] },
    },
  ],
  emily: [
    {
      title: "Take calcium tablet",
      category: "medication",
      priority: "normal",
      startMinute: 540,
      dueOffsetMinutes: 90,
      recurrence: { frequency: "daily", interval: 1 },
    },
    {
      title: "Eat lunch",
      category: "meal",
      priority: "normal",
      startMinute: 780, // 13:00
      dueOffsetMinutes: 120,
      recurrence: { frequency: "daily", interval: 1 },
    },
    {
      title: "Water the houseplants",
      category: "household",
      priority: "normal",
      startMinute: 990, // 16:30
      dueOffsetMinutes: 180,
      recurrence: { frequency: "weekly", interval: 1, weekdays: [2, 5] },
    },
  ],
  grace: [
    {
      title: "Take diabetes tablet",
      category: "medication",
      priority: "high",
      startMinute: 480,
      dueOffsetMinutes: 60,
      recurrence: { frequency: "daily", interval: 1 },
      // Demonstrates completion-photo verification (research gap 1).
      requireCompletionImage: false,
    },
    {
      title: "Check blood sugar",
      description: "Write the reading in the notebook by the window.",
      category: "personal_care",
      priority: "high",
      startMinute: 465,
      dueOffsetMinutes: 60,
      recurrence: { frequency: "daily", interval: 1 },
    },
    {
      title: "Evening stretches",
      category: "exercise",
      priority: "normal",
      startMinute: 1110, // 18:30
      dueOffsetMinutes: 120,
      recurrence: { frequency: "weekly", interval: 1, weekdays: [1, 3, 5] },
    },
  ],
});

/** Reflection notes, mixing private and shared to exercise the privacy rules. */
const REFLECTIONS = Object.freeze([
  {
    text: "Slept well. The garden is looking good this week.",
    visibility: "shared",
  },
  {
    text: "Knee was sore today so I walked less than usual.",
    visibility: "shared",
  },
  {
    text: "Feeling a bit lonely today. I did not want to say so on the phone.",
    visibility: "private",
  },
  {
    text: "Sarah called in the evening. That always helps.",
    visibility: "shared",
  },
  {
    text: "Did not sleep much. I keep worrying about the clinic visit.",
    visibility: "private",
  },
  {
    text: "Good day. Ate properly and finished everything.",
    visibility: "shared",
  },
]);

const COMPLETION_NOTES = Object.freeze([
  "Taken with breakfast.",
  "Done.",
  "A bit late but finished.",
  "Took it with water as usual.",
  "Finished, felt fine afterwards.",
]);

const UNABLE_NOTES = Object.freeze([
  "Felt dizzy this morning so I sat down instead.",
  "It was raining heavily.",
  "Ran out of tablets, need a new box.",
]);

/**
 * Picks a check-in answer set whose tone matches how the day actually went, so
 * the mood/sleep/stress trends in the weekly report are coherent rather than
 * random noise.
 */
function answersForDay(random, wentWell) {
  const good = {
    mood: ["very_good", "good", "good", "okay"],
    energy: ["high", "normal", "normal"],
    sleep: ["good", "good", "average"],
    stress: ["not_stressed", "not_stressed", "slightly_stressed"],
    activities: ["completed", "completed", "partially_completed"],
  };

  const poor = {
    mood: ["okay", "low", "low", "very_low"],
    energy: ["low", "low", "normal"],
    sleep: ["poor", "poor", "average"],
    stress: ["slightly_stressed", "very_stressed", "very_stressed"],
    activities: ["partially_completed", "not_completed", "partially_completed"],
  };

  const source = wentWell ? good : poor;
  const pick = (list) => list[Math.floor(random() * list.length)];

  return {
    mood: pick(source.mood),
    energy: pick(source.energy),
    sleep: pick(source.sleep),
    stress: pick(source.stress),
    activities: pick(source.activities),
  };
}

module.exports = {
  PEOPLE,
  SUPPORTER_LABEL,
  TASK_TEMPLATES,
  REFLECTIONS,
  COMPLETION_NOTES,
  UNABLE_NOTES,
  createRandom,
  answersForDay,
};
