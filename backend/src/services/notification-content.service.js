/**
 * Builds notification titles and previews.
 *
 * Two Investigation Report findings pull in opposite directions here, and this
 * module is where they are reconciled:
 *
 *  - 60.6% of survey respondents said a reminder naming the person who set it
 *    would motivate them, and interviewees described a named reminder as
 *    "personal communication rather than an automated one". So reminders use
 *    the caregiver's name.
 *
 *  - 63.3% rated data privacy 4 or 5 out of 5. A lock-screen preview is read by
 *    anyone holding the phone, so it must never carry health detail.
 *
 * The rule: a preview may say WHO and WHEN, never WHAT-ABOUT-YOUR-HEALTH.
 * `safePreview` is the only string any push or email channel is allowed to
 * render. Reflection text and completion notes never reach it.
 */

const CATEGORY_SAFE_NOUNS = Object.freeze({
  medication: "a task",
  meal: "a task",
  exercise: "a task",
  appointment: "a task",
  household: "a task",
  personal_care: "a task",
  general: "a task",
});

/** Renders a minute-of-day as a friendly local time, e.g. 630 -> "10:30 AM". */
function formatMinute(minuteOfDay) {
  const hours24 = Math.floor(minuteOfDay / 60) % 24;
  const minutes = minuteOfDay % 60;
  const suffix = hours24 < 12 ? "AM" : "PM";
  const hours12 = hours24 % 12 === 0 ? 12 : hours24 % 12;
  return `${hours12}:${String(minutes).padStart(2, "0")} ${suffix}`;
}

/** The minute-of-day of an instant, in a given zone. */
function minuteOfDayInZone(instant, timeZone) {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone,
    hour12: false,
    hour: "2-digit",
    minute: "2-digit",
  }).formatToParts(instant);

  const field = {};
  for (const part of parts) {
    if (part.type !== "literal") field[part.type] = Number(part.value);
  }
  const hour = field.hour === 24 ? 0 : field.hour;
  return hour * 60 + field.minute;
}

/** First name only: a preview should not carry a full identity. */
function firstName(fullName) {
  if (!fullName) return "Someone";
  return String(fullName).trim().split(/\s+/)[0];
}

/**
 * Whether a title is safe to show. When the recipient has asked for private
 * previews we fall back to a neutral string that reveals nothing at all.
 */
function applyPrivacyMode(content, { hidePreviews }) {
  if (!hidePreviews) return content;
  return {
    title: "Careminder",
    safePreview: "You have a new update. Open the app to see it.",
  };
}

/* --------------------------------- builders -------------------------------- */

/**
 * Task reminder sent to the Secondary user.
 * Names the caregiver, and the task title only when it is not a health
 * category. Medication titles frequently contain a drug name, so those are
 * generalised even in the non-private mode.
 */
function taskReminder({
  caregiverName,
  taskTitle,
  category,
  dueAt,
  timezone,
  hidePreviews,
  isDue = false,
}) {
  const who = firstName(caregiverName);
  const when = formatMinute(minuteOfDayInZone(dueAt, timezone));

  const revealsHealth =
    category === "medication" || category === "personal_care";
  const what = revealsHealth ? CATEGORY_SAFE_NOUNS[category] : taskTitle;

  return applyPrivacyMode(
    {
      title: `A reminder from ${who}`,
      safePreview: isDue
        ? `${what} is due now and may be marked missed if it is not completed.`
        : revealsHealth
          ? `${who} asked you to do ${what} at ${when}.`
          : `${who} asked you to ${lowerFirst(what)} at ${when}.`,
    },
    { hidePreviews },
  );
}

function lowerFirst(value) {
  if (!value) return value;
  return value.charAt(0).toLowerCase() + value.slice(1);
}

/** Daily check-in reminder sent to the Secondary user. */
function checkInReminder({ caregiverName, hidePreviews }) {
  const who = firstName(caregiverName);
  return applyPrivacyMode(
    {
      title: "Time for your check-in",
      safePreview: `${who} would like to know how you are doing today.`,
    },
    { hidePreviews },
  );
}

/**
 * Missed-task alert sent to the caregiver. Names the person and the time, never
 * the medication or the health context.
 */
function missedTask({
  secondaryName,
  taskTitle,
  category,
  dueAt,
  timezone,
  hidePreviews,
}) {
  const who = firstName(secondaryName);
  const when = formatMinute(minuteOfDayInZone(dueAt, timezone));
  const revealsHealth =
    category === "medication" || category === "personal_care";

  return applyPrivacyMode(
    {
      title: `${who} missed a task`,
      safePreview: revealsHealth
        ? `A task due at ${when} has not been marked done.`
        : `"${truncate(taskTitle, 40)}" due at ${when} has not been marked done.`,
    },
    { hidePreviews },
  );
}

/**
 * Missed-task notification sent to the Secondary user (care receiver).
 * Tells them which task they missed so they are aware, and they can
 * dismiss/clear it from their inbox.
 */
function missedTaskSecondary({ taskTitle, category, dueAt, timezone, hidePreviews }) {
  const when = formatMinute(minuteOfDayInZone(dueAt, timezone));
  const revealsHealth = category === "medication" || category === "personal_care";

  return applyPrivacyMode(
    {
      title: "You missed a task",
      safePreview: revealsHealth
        ? `A task due at ${when} was not completed.`
        : `"${truncate(taskTitle, 40)}" was due at ${when} and was not completed.`,
    },
    { hidePreviews },
  );
}
function missedCheckIn({ secondaryName, expectedAt, timezone, hidePreviews }) {
  const who = firstName(secondaryName);
  const when = formatMinute(minuteOfDayInZone(expectedAt, timezone));

  return applyPrivacyMode(
    {
      title: `${who} has not checked in`,
      safePreview: `There is no check-in yet today. It was expected around ${when}.`,
    },
    { hidePreviews },
  );
}

/** Completion notice sent to the caregiver. Never carries the completion note. */
function taskCompleted({
  secondaryName,
  taskTitle,
  category,
  timing,
  hidePreviews,
}) {
  const who = firstName(secondaryName);
  const revealsHealth =
    category === "medication" || category === "personal_care";
  const late = timing === "late" ? " (a little late)" : "";

  return applyPrivacyMode(
    {
      title: `${who} finished a task`,
      safePreview: revealsHealth
        ? `A task was marked done${late}.`
        : `"${truncate(taskTitle, 40)}" was marked done${late}.`,
    },
    { hidePreviews },
  );
}

/**
 * Activity pattern alert. The disclaimer is part of the message body, so the
 * caregiver cannot see the signal without seeing that it is not medical advice.
 */
function activityAlert({ secondaryName, summary, hidePreviews }) {
  const who = firstName(secondaryName);
  return applyPrivacyMode(
    {
      title: `Activity pattern for ${who}`,
      safePreview: `${truncate(summary, 120)} This is app activity, not medical advice.`,
    },
    { hidePreviews },
  );
}

function truncate(value, maxLength) {
  const text = String(value || "");
  return text.length <= maxLength ? text : `${text.slice(0, maxLength - 1)}…`;
}

/**
 * Final safety net applied by the notification service to every message before
 * it is stored. Any attempt to place reflection or note text in a preview is a
 * bug; this makes it a loud one in development rather than a silent leak.
 */
const FORBIDDEN_PREVIEW_FIELDS = [
  "reflection",
  "note",
  "reflectionText",
  "completionNote",
];

function assertPreviewIsSafe(content, source = {}) {
  for (const field of FORBIDDEN_PREVIEW_FIELDS) {
    const value = source[field];
    if (typeof value !== "string" || value.length < 4) continue;
    if (content.safePreview.includes(value) || content.title.includes(value)) {
      throw new Error(
        `Notification preview would leak private ${field} content. This is a bug.`,
      );
    }
  }
  return content;
}

/**
 * Missed-task notification sent to the Secondary user (care receiver).
 * They see which task they missed so they are aware, and can clear it.
 */
function missedTaskSecondary({ taskTitle, category, dueAt, timezone, hidePreviews }) {
  const when = formatMinute(minuteOfDayInZone(dueAt, timezone));
  const revealsHealth = category === "medication" || category === "personal_care";

  return applyPrivacyMode(
    {
      title: "You missed a task",
      safePreview: revealsHealth
        ? `A task due at ${when} was not completed.`
        : `"${truncate(taskTitle, 40)}" was due at ${when} and was not completed.`,
    },
    { hidePreviews },
  );
}

/**
 * Full email body for a missed-task alert to the caregiver.
 * Email can carry the actual task name and time since it arrives on the
 * caregiver's own device, not on a shared lock screen.
 */
function missedTaskEmail({ secondaryName, taskTitle, category, dueAt, timezone }) {
  const who = secondaryName || "The person you support";
  const when = formatMinute(minuteOfDayInZone(dueAt, timezone));
  const revealsHealth = category === "medication" || category === "personal_care";
  const what = revealsHealth ? "a task" : `"${taskTitle}"`;

  const dateStr = new Intl.DateTimeFormat("en-US", {
    timeZone: timezone,
    weekday: "long",
    day: "numeric",
    month: "long",
  }).format(dueAt);

  return {
    subject: `${firstName(secondaryName)} missed a task — ${revealsHealth ? "action needed" : taskTitle}`,
    text: [
      `Hi,`,
      ``,
      `This is an automated alert from Careminder.`,
      ``,
      `${who} missed ${what} that was due at ${when} on ${dateStr}.`,
      ``,
      `You can view the task and mark it reviewed in the Careminder app.`,
      ``,
      `This message is informational only and is not medical advice or an emergency notification.`,
    ].join("\n"),
  };
}

module.exports = {
  taskReminder,
  checkInReminder,
  missedTask,
  missedTaskEmail,
  missedTaskSecondary,
  missedCheckIn,
  taskCompleted,
  activityAlert,
  assertPreviewIsSafe,
  formatMinute,
  minuteOfDayInZone,
  firstName,
};
