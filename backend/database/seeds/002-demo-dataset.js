/**
 * 002-demo-dataset.js
 * -------------------
 * Builds a complete, realistic development dataset: accounts, care
 * connections, tasks, 30 days of task history, 30 days of check-ins, the
 * notifications those events produced, and one activity alert.
 *
 * Run with:
 *   npm run db:seed
 *
 * The script is idempotent by identity (phone / username), so re-running it
 * refreshes the dataset rather than duplicating it. It refuses to run against
 * NODE_ENV=production.
 *
 * All people are fictional. See seed-data.js.
 */

const path = require("node:path");
const bcrypt = require("bcryptjs");
const dotenv = require("dotenv");

dotenv.config({ path: path.resolve(__dirname, "../../.env"), quiet: true });

const env = require("../../src/config/env");
const { connectDatabase, disconnectDatabase } = require("../../src/config/database");
const models = require("../../src/models");
const recurrence = require("../../src/services/recurrence.service");
const content = require("../../src/services/notification-content.service");
const {
  PEOPLE,
  SUPPORTER_LABEL,
  TASK_TEMPLATES,
  REFLECTIONS,
  COMPLETION_NOTES,
  UNABLE_NOTES,
  createRandom,
  answersForDay,
} = require("./seed-data");

const {
  User,
  CareRelationship,
  Task,
  TaskOccurrence,
  CheckInSchedule,
  CheckIn,
  Notification,
  ActivityAlert,
  Device,
  SystemSettings,
} = models;

const HISTORY_DAYS = 30;
const FUTURE_DAYS = 14;
const CONSENT_POLICY_VERSION = "care-consent-v1";
const TIMEZONE = env.defaultTimezone;

const random = createRandom();
const now = new Date();
const today = recurrence.currentLocalDate(TIMEZONE, now);

function log(message) {
  console.log(message);
}

/* -------------------------------------------------------------------------- */
/*  Accounts                                                                  */
/* -------------------------------------------------------------------------- */

async function upsertUser({ filter, build, password }) {
  const passwordHash = await bcrypt.hash(password, env.bcryptRounds);
  let user = await User.findOne(filter).select("+auth.passwordHash");

  if (user) {
    const fresh = build(passwordHash);
    user.status = "active";
    user.profile = { ...user.profile.toObject(), ...fresh.profile };
    user.auth.passwordHash = passwordHash;
    user.auth.mustChangePassword = fresh.auth.mustChangePassword ?? false;
    user.auth.failedLoginAttempts = 0;
    user.auth.lockedUntil = undefined;
    await user.save();
    return user;
  }

  return User.create(build(passwordHash));
}

async function seedAccounts() {
  const created = { primaries: new Map(), secondaries: new Map() };

  const admin = await upsertUser({
    filter: { "profile.emailNormalized": PEOPLE.admin.email },
    password: PEOPLE.admin.password,
    build: (passwordHash) => ({
      role: "admin",
      status: "active",
      profile: {
        fullName: PEOPLE.admin.fullName,
        emailNormalized: PEOPLE.admin.email,
        timezone: TIMEZONE,
      },
      auth: { passwordHash, passwordChangedAt: now },
    }),
  });
  log(`Admin ready: ${PEOPLE.admin.email}`);

  for (const person of PEOPLE.primaries) {
    const user = await upsertUser({
      filter: { "profile.phoneE164": person.phone },
      password: person.password,
      build: (passwordHash) => ({
        role: "primary",
        status: "active",
        profile: {
          fullName: person.fullName,
          phoneE164: person.phone,
          emailNormalized: person.email,
          timezone: TIMEZONE,
        },
        auth: { passwordHash, passwordChangedAt: now },
        notificationPreferences: {},
      }),
    });
    created.primaries.set(person.key, user);
  }
  log(`Primary users ready: ${PEOPLE.primaries.length}`);

  for (const person of PEOPLE.secondaries) {
    const user = await upsertUser({
      filter: { "profile.usernameNormalized": person.username },
      password: person.password,
      build: (passwordHash) => ({
        role: "secondary",
        status: "active",
        profile: {
          fullName: person.fullName,
          usernameNormalized: person.username,
          dateOfBirth: new Date(person.dateOfBirth),
          timezone: TIMEZONE,
        },
        auth: {
          passwordHash,
          passwordChangedAt: now,
          // Demo accounts skip the forced password change so a supervisor can
          // log straight in. Real accounts created through the API do not.
          mustChangePassword: false,
        },
        createdByUserId: created.primaries.get(person.ownerKey)._id,
      }),
    });
    created.secondaries.set(person.key, user);
  }
  log(`Secondary users ready: ${PEOPLE.secondaries.length}`);

  return { admin, ...created };
}

/* -------------------------------------------------------------------------- */
/*  Care connections and accessibility                                        */
/* -------------------------------------------------------------------------- */

async function seedConnections({ primaries, secondaries }) {
  const relationships = new Map();

  for (const person of PEOPLE.secondaries) {
    const secondary = secondaries.get(person.key);
    const owner = primaries.get(person.ownerKey);

    const relationship = await CareRelationship.findOneAndUpdate(
      { primaryUserId: owner._id, secondaryUserId: secondary._id },
      {
        $set: {
          careRole: "owner",
          relationshipLabel: person.relationshipLabel,
          status: "active",
          consent: {
            assertedByPrimaryAt: now,
            confirmedBySecondaryAt: now,
            policyVersion: CONSENT_POLICY_VERSION,
          },
          permissions: {
            manageTasks: true,
            viewTaskStatus: true,
            viewCompletionNotes: true,
            viewCompletionImages: true,
            viewCheckInSummary: true,
            receiveMissedTaskAlerts: true,
            receiveMissedCheckInAlerts: true,
            // Only Ram allows additional caregivers -- this is what permits the
            // multi-caregiver connection below.
            allowAdditionalCaregivers: person.supporterKeys.length > 0,
            manageCredentials: false,
          },
        },
      },
      { upsert: true, new: true, setDefaultsOnInsert: true }
    );

    relationships.set(person.key, relationship);

    /* Additional caregivers: the collaborative-care research gap. */
    for (const supporterKey of person.supporterKeys) {
      const supporter = primaries.get(supporterKey);

      await CareRelationship.findOneAndUpdate(
        { primaryUserId: supporter._id, secondaryUserId: secondary._id },
        {
          $set: {
            careRole: "supporter",
            relationshipLabel: SUPPORTER_LABEL[person.key] || "Family",
            status: "active",
            consent: {
              assertedByPrimaryAt: now,
              confirmedBySecondaryAt: now,
              policyVersion: CONSENT_POLICY_VERSION,
            },
            // A supporter deliberately gets LESS than the owner: they can see
            // status and receive alerts, but not read completion notes or
            // manage tasks. This demonstrates per-flag sharing rather than an
            // all-or-nothing connection.
            permissions: {
              manageTasks: false,
              viewTaskStatus: true,
              viewCompletionNotes: false,
              viewCompletionImages: false,
              viewCheckInSummary: true,
              receiveMissedTaskAlerts: true,
              receiveMissedCheckInAlerts: true,
              allowAdditionalCaregivers: false,
              manageCredentials: false,
            },
          },
        },
        { upsert: true, new: true, setDefaultsOnInsert: true }
      );
      log(`  Additional caregiver linked: ${supporter.profile.fullName} supports ${secondary.profile.fullName}`);
    }

    /* Check-in schedule. */
    await CheckInSchedule.findOneAndUpdate(
      { secondaryUserId: secondary._id },
      {
        $set: {
          managedByRelationshipId: relationship._id,
          enabled: true,
          timezone: TIMEZONE,
          timeMinute: person.checkInMinute,
          reminderLeadMinutes: 15,
          missedAfterMinutes: person.missedAfterMinutes,
          missedAlertEnabled: true,
          revision: 1,
        },
      },
      { upsert: true, new: true, setDefaultsOnInsert: true }
    );

    /* A registered device carrying the accessibility settings. */
    await Device.findOneAndUpdate(
      { installationId: `demo-device-${person.key}` },
      {
        $set: {
          userId: secondary._id,
          platform: "android",
          deviceName: `${person.fullName.split(" ")[0]}'s phone`,
          appVersion: "1.0.0",
          status: "active",
          trustedAt: now,
          lastSeenAt: now,
          accessibility: person.accessibility,
        },
      },
      { upsert: true, new: true, setDefaultsOnInsert: true }
    );
  }

  log(`Care connections ready: ${relationships.size} owners plus supporters`);
  return relationships;
}

/* -------------------------------------------------------------------------- */
/*  Tasks and occurrence history                                              */
/* -------------------------------------------------------------------------- */

async function seedTasks({ primaries, secondaries }, relationships) {
  const tasks = [];

  for (const person of PEOPLE.secondaries) {
    const secondary = secondaries.get(person.key);
    const owner = primaries.get(person.ownerKey);
    const relationship = relationships.get(person.key);

    for (const template of TASK_TEMPLATES[person.key] || []) {
      const task = await Task.findOneAndUpdate(
        { assignedToUserId: secondary._id, title: template.title },
        {
          $set: {
            relationshipId: relationship._id,
            createdByUserId: owner._id,
            description: template.description,
            category: template.category,
            priority: template.priority || "normal",
            requireCompletionImage: template.requireCompletionImage || false,
            state: "active",
            schedule: {
              timezone: TIMEZONE,
              startLocalDate: recurrence.addLocalDays(today, -HISTORY_DAYS),
              startMinute: template.startMinute,
              dueOffsetMinutes: template.dueOffsetMinutes || 60,
              revision: 1,
              recurrence: template.recurrence,
            },
            reminderPolicy: {
              enabled: true,
              rules: [{ ruleId: "at-start", relativeTo: "start", offsetMinutes: 0 }],
              snooze: { enabled: true, allowedMinutes: [10, 30], maxCount: 3 },
              missedAlert: { enabled: true, delayMinutes: 30 },
            },
          },
        },
        { upsert: true, new: true, setDefaultsOnInsert: true }
      );

      tasks.push({ task, person });
    }
  }

  log(`Tasks ready: ${tasks.length}`);
  return tasks;
}

/**
 * Decides how a past occurrence turned out.
 *
 * Uses the person's reliability, with a deliberate decline in the final week
 * for anyone flagged `recentDecline`, so the baseline-deviation activity rule
 * has something real to detect.
 */
function outcomeFor(person, localDate) {
  const daysAgo = recurrence.daysBetween(localDate, today);
  const inRecentWeek = daysAgo <= 6;

  const reliability =
    person.recentDecline && inRecentWeek ? person.reliability - 0.45 : person.reliability;

  const roll = random();
  if (roll < reliability) return "completed";
  if (roll < reliability + 0.05) return "unable";
  return "missed";
}

async function seedOccurrences(tasks) {
  const fromLocalDate = recurrence.addLocalDays(today, -HISTORY_DAYS);
  const toLocalDate = recurrence.addLocalDays(today, FUTURE_DAYS);

  let created = 0;
  const operations = [];

  for (const { task, person } of tasks) {
    const planned = recurrence.buildOccurrences(task, {
      fromLocalDate,
      toLocalDate,
      maxOccurrences: 400,
    });

    for (const item of planned) {
      const isPast = item.dueAt.getTime() < now.getTime();
      const document = {
        taskId: task._id,
        relationshipId: task.relationshipId,
        assignedToUserId: task.assignedToUserId,
        scheduleRevision: item.scheduleRevision,
        localDate: item.localDate,
        scheduledStartAt: item.scheduledStartAt,
        dueAt: item.dueAt,
        snapshot: { title: task.title, category: task.category, priority: task.priority },
        state: "scheduled",
        snoozeCount: 0,
        remindersPaused: false,
        createdAt: item.scheduledStartAt,
        updatedAt: item.scheduledStartAt,
      };

      if (isPast) {
        const outcome = outcomeFor(person, item.localDate);
        document.state = outcome;

        if (outcome === "missed") {
          document.missedAt = new Date(item.dueAt.getTime() + 30 * 60 * 1000);
        } else {
          // Most completions are on time; a minority land after the due time,
          // so the "late" timing in the UI has real examples.
          const late = random() < 0.18;
          const completedAt = new Date(
            item.dueAt.getTime() + (late ? 45 : -20) * 60 * 1000
          );

          document.completion = {
            outcome,
            completedAt,
            serverReceivedAt: completedAt,
            timing: late ? "late" : "on_time",
            note:
              outcome === "unable"
                ? UNABLE_NOTES[Math.floor(random() * UNABLE_NOTES.length)]
                : random() < 0.35
                  ? COMPLETION_NOTES[Math.floor(random() * COMPLETION_NOTES.length)]
                  : undefined,
          };
        }
      }

      operations.push({
        updateOne: {
          filter: { taskId: task._id, scheduledStartAt: item.scheduledStartAt },
          update: { $set: document },
          upsert: true,
        },
      });
      created += 1;
    }
  }

  // Batched so a 30-day, multi-person history is a handful of round trips.
  for (let index = 0; index < operations.length; index += 500) {
    await TaskOccurrence.bulkWrite(operations.slice(index, index + 500), { ordered: false });
  }

  log(`Task occurrences ready: ${created} (${HISTORY_DAYS} days of history, ${FUTURE_DAYS} days ahead)`);
  return created;
}

/* -------------------------------------------------------------------------- */
/*  Check-in history                                                          */
/* -------------------------------------------------------------------------- */

async function seedCheckIns({ secondaries }, relationships) {
  let created = 0;

  for (const person of PEOPLE.secondaries) {
    const secondary = secondaries.get(person.key);
    const schedule = await CheckInSchedule.findOne({ secondaryUserId: secondary._id });
    const relationship = relationships.get(person.key);
    const operations = [];

    for (let daysAgo = HISTORY_DAYS; daysAgo >= 0; daysAgo -= 1) {
      const localDate = recurrence.addLocalDays(today, -daysAgo);
      const scheduledFor = recurrence.localTimeToUtc(localDate, schedule.timeMinute, TIMEZONE);
      const dueAt = new Date(scheduledFor.getTime() + schedule.missedAfterMinutes * 60 * 1000);

      const document = {
        secondaryUserId: secondary._id,
        scheduleId: schedule._id,
        scheduleRevision: schedule.revision,
        localDate,
        timezone: TIMEZONE,
        scheduledFor,
        dueAt,
        state: "scheduled",
        createdAt: scheduledFor,
        updatedAt: scheduledFor,
      };

      if (dueAt.getTime() < now.getTime()) {
        const inRecentWeek = daysAgo <= 6;
        const submitRate =
          person.recentDecline && inRecentWeek ? 0.45 : person.reliability;
        const submitted = random() < submitRate;

        if (submitted) {
          const wentWell = random() < (person.recentDecline && inRecentWeek ? 0.25 : 0.75);
          const submittedAt = new Date(scheduledFor.getTime() + Math.floor(random() * 40) * 60000);

          document.state = "submitted";
          document.submittedAt = submittedAt;
          document.serverReceivedAt = submittedAt;
          document.answers = answersForDay(random, wentWell);

          // Roughly one day in four carries a written reflection, mixing
          // private and shared so the privacy rules have real data to enforce.
          if (random() < 0.25) {
            const reflection = REFLECTIONS[Math.floor(random() * REFLECTIONS.length)];
            document.reflection = {
              text: reflection.text,
              visibility: reflection.visibility,
              sharedWithRelationshipIds:
                reflection.visibility === "shared" ? [relationship._id] : [],
            };
          }
        } else {
          document.state = "missed";
        }
      }

      operations.push({
        updateOne: {
          filter: { secondaryUserId: secondary._id, localDate },
          update: { $set: document },
          upsert: true,
        },
      });
      created += 1;
    }

    await CheckIn.bulkWrite(operations, { ordered: false });
  }

  log(`Check-ins ready: ${created} across ${PEOPLE.secondaries.length} people`);
  return created;
}

/* -------------------------------------------------------------------------- */
/*  Notifications and activity alerts                                         */
/* -------------------------------------------------------------------------- */

/**
 * Generates the notifications the seeded history would genuinely have produced,
 * so the notification list, unread badge and Admin delivery view all have real
 * rows rather than being empty on a fresh install.
 */
async function seedNotifications({ secondaries }) {
  let created = 0;

  for (const person of PEOPLE.secondaries) {
    const secondary = secondaries.get(person.key);

    const relationships = await CareRelationship.find({
      secondaryUserId: secondary._id,
      status: "active",
    });

    const missedCheckIns = await CheckIn.find({
      secondaryUserId: secondary._id,
      state: "missed",
    })
      .sort({ localDate: -1 })
      .limit(4);

    const missedTasks = await TaskOccurrence.find({
      assignedToUserId: secondary._id,
      state: "missed",
    })
      .sort({ dueAt: -1 })
      .limit(6);

    for (const relationship of relationships) {
      const recipient = await User.findById(relationship.primaryUserId).select(
        "notificationPreferences profile.timezone"
      );
      const hidePreviews =
        recipient?.notificationPreferences?.hidePrivateNotificationPreviews !== false;

      const rows = [];

      for (const checkIn of missedCheckIns) {
        const message = content.missedCheckIn({
          secondaryName: secondary.profile.fullName,
          expectedAt: checkIn.scheduledFor,
          timezone: TIMEZONE,
          hidePreviews,
        });

        rows.push({
          recipientUserId: relationship.primaryUserId,
          actorUserId: secondary._id,
          relationshipId: relationship._id,
          kind: "missed_check_in",
          title: message.title,
          safePreview: message.safePreview,
          relatedEntity: { type: "check_in", id: checkIn._id },
          scheduledFor: checkIn.dueAt,
          deliveries: [
            { channel: "in_app", status: "delivered", attemptCount: 1, lastAttemptAt: checkIn.dueAt },
            // One failed push per person gives the Admin notification-failure
            // screen something real to display.
            {
              channel: "push",
              status: random() < 0.15 ? "failed" : "sent",
              attemptCount: 1,
              failureCode: random() < 0.15 ? "no_push_token" : undefined,
              lastAttemptAt: checkIn.dueAt,
            },
          ],
          dedupeKey: `missed_check_in:${checkIn._id}`,
          readAt: random() < 0.5 ? new Date(checkIn.dueAt.getTime() + 3600000) : undefined,
          createdAt: checkIn.dueAt,
          updatedAt: checkIn.dueAt,
        });
      }

      for (const occurrence of missedTasks) {
        const message = content.missedTask({
          secondaryName: secondary.profile.fullName,
          taskTitle: occurrence.snapshot?.title,
          category: occurrence.snapshot?.category,
          dueAt: occurrence.dueAt,
          timezone: TIMEZONE,
          hidePreviews,
        });

        rows.push({
          recipientUserId: relationship.primaryUserId,
          actorUserId: secondary._id,
          relationshipId: relationship._id,
          kind: "missed_task",
          title: message.title,
          safePreview: message.safePreview,
          relatedEntity: { type: "task_occurrence", id: occurrence._id },
          scheduledFor: occurrence.missedAt || occurrence.dueAt,
          deliveries: [
            { channel: "in_app", status: "delivered", attemptCount: 1 },
            { channel: "push", status: "sent", attemptCount: 1 },
          ],
          dedupeKey: `missed_task:${occurrence._id}`,
          readAt: random() < 0.4 ? new Date() : undefined,
          createdAt: occurrence.missedAt || occurrence.dueAt,
          updatedAt: occurrence.missedAt || occurrence.dueAt,
        });
      }

      for (const row of rows) {
        await Notification.updateOne(
          { recipientUserId: row.recipientUserId, dedupeKey: row.dedupeKey },
          { $set: row },
          { upsert: true, timestamps: false }
        );
        created += 1;
      }
    }
  }

  log(`Notifications ready: ${created}`);
  return created;
}

/**
 * Raises an activity alert for the person whose recent week declined, so the
 * rule-based monitoring feature is visible without waiting for the scheduler.
 */
async function seedActivityAlerts({ secondaries }, relationships) {
  let created = 0;

  for (const person of PEOPLE.secondaries) {
    if (!person.recentDecline) continue;

    const secondary = secondaries.get(person.key);
    const relationship = relationships.get(person.key);
    const windowStart = recurrence.addLocalDays(today, -6);

    const observed = await TaskOccurrence.countDocuments({
      assignedToUserId: secondary._id,
      state: "missed",
      localDate: { $gte: windowStart, $lte: today },
    });

    if (observed < 4) continue;

    await ActivityAlert.updateOne(
      { dedupeKey: `activity:${secondary._id}:repeated_missed_tasks:${today}` },
      {
        $set: {
          secondaryUserId: secondary._id,
          relationshipId: relationship._id,
          rule: "repeated_missed_tasks",
          severity: "attention",
          evidence: { windowDays: 7, observed, threshold: 4 },
          summary: `${observed} tasks were missed in the last 7 days.`,
          windowStartLocalDate: windowStart,
          windowEndLocalDate: today,
          status: "open",
          dedupeKey: `activity:${secondary._id}:repeated_missed_tasks:${today}`,
        },
      },
      { upsert: true, setDefaultsOnInsert: true }
    );

    created += 1;
    log(`  Activity alert raised for ${secondary.profile.fullName}: ${observed} missed tasks this week`);
  }

  log(`Activity alerts ready: ${created}`);
  return created;
}

/* -------------------------------------------------------------------------- */
/*  Runner                                                                    */
/* -------------------------------------------------------------------------- */

function printCredentials() {
  log("\n" + "=".repeat(70));
  log("DEMO ACCOUNTS (development only -- all people are fictional)");
  log("=".repeat(70));

  log("\nADMIN  (email + password)");
  log(`  ${PEOPLE.admin.email.padEnd(34)} ${PEOPLE.admin.password}`);

  log("\nCAREGIVERS / PRIMARY USERS  (phone + password)");
  for (const person of PEOPLE.primaries) {
    log(`  ${person.phone.padEnd(34)} ${person.password}   ${person.fullName}`);
    log(`      ${person.note}`);
  }

  log("\nCARE RECEIVERS / SECONDARY USERS  (username + password)");
  for (const person of PEOPLE.secondaries) {
    log(`  ${person.username.padEnd(34)} ${person.password}   ${person.fullName}`);
  }

  log("\nWHAT TO LOOK AT");
  log("  - Log in as Sarah to see two care receivers on one dashboard.");
  log("  - Log in as Michael: he supports Thomas too, but cannot see completion");
  log("    notes or manage tasks (per-flag sharing, not all-or-nothing).");
  log("  - Log in as Olivia: Grace's recent week declined, so an Activity Alert");
  log("    is open on her dashboard.");
  log("  - Log in as Olivia and try to reach Thomas's data: it returns 404.");
  log("  - Thomas's device has large text, large buttons and high contrast set.");
  log("=".repeat(70) + "\n");
}

async function run() {
  if (env.nodeEnv === "production") {
    throw new Error("Refusing to seed demonstration data into a production database.");
  }

  await connectDatabase();

  try {
    log(`Seeding demonstration data (timezone ${TIMEZONE}, today ${today})\n`);

    const accounts = await seedAccounts();
    const relationships = await seedConnections(accounts);
    const tasks = await seedTasks(accounts, relationships);

    await seedOccurrences(tasks);
    await seedCheckIns(accounts, relationships);
    await seedNotifications(accounts);
    await seedActivityAlerts(accounts, relationships);

    await SystemSettings.updateOne(
      { key: "global" },
      { $setOnInsert: { key: "global" } },
      { upsert: true }
    );

    printCredentials();
  } finally {
    await disconnectDatabase();
  }
}

run().catch((error) => {
  console.error(`\nSeeding failed: ${error.message}`);
  process.exitCode = 1;
});
