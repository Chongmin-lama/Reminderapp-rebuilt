const monitoring = require("../services/monitoring.service");
const notificationService = require("../services/notification.service");
const { sendExpoPush } = require("../services/transports/expo-push.transport");
const { sendEmail } = require("../services/transports/email.transport");

/**
 * In-process background scheduler.
 *
 * Deliberately a plain interval loop rather than a queue system: the
 * Investigation Report's constraints rule out heavyweight infrastructure, and a
 * single API instance is the target deployment. Every job is idempotent and
 * conditional, so moving to a real queue later requires no change to the
 * services themselves -- only to what calls them.
 *
 * Jobs never overlap: a still-running tick is skipped rather than queued, which
 * prevents a slow database from stacking up concurrent monitoring passes.
 */

const DEFAULT_INTERVAL_MS = 60 * 1000;

const JOBS = [
  {
    name: "materialise-check-ins",
    everyTicks: 5, // roughly every 5 minutes
    run: () => monitoring.materialiseDueCheckIns(),
  },
  {
    name: "detect-missed-check-ins",
    everyTicks: 5,
    run: () => monitoring.detectMissedCheckIns(),
  },
  {
    name: "create-check-in-reminders",
    everyTicks: 1,
    run: () => monitoring.createCheckInReminders(),
  },
  {
    name: "create-task-reminders",
    everyTicks: 1,
    run: () => monitoring.createTaskReminders(),
  },
  {
    name: "detect-missed-tasks",
    everyTicks: 5,
    run: () => monitoring.detectMissedTasks(),
  },
  {
    name: "deliver-notifications",
    everyTicks: 1,
    run: () =>
      notificationService.processQueuedDeliveries({
        transports: { push: sendExpoPush, email: sendEmail },
      }),
  },
  {
    name: "evaluate-activity-patterns",
    everyTicks: 60, // hourly: a pattern is not a real-time signal
    run: () => monitoring.evaluateActivityPatterns(),
  },
];

let timer = null;
let tick = 0;
let running = false;

async function runTick() {
  if (running) {
    console.warn("Scheduler tick skipped: previous tick still running.");
    return;
  }

  running = true;
  tick += 1;

  try {
    for (const job of JOBS) {
      if (tick % job.everyTicks !== 0) continue;

      try {
        const result = await job.run();
        if (
          result &&
          Object.values(result).some(
            (value) => typeof value === "number" && value > 0,
          )
        ) {
          console.log(`[scheduler] ${job.name}:`, JSON.stringify(result));
        }
      } catch (error) {
        // One failing job must not stop the others, and must not crash the API.
        console.error(`[scheduler] ${job.name} failed: ${error.message}`);
      }
    }
  } finally {
    running = false;
  }
}

function startScheduler({ intervalMs = DEFAULT_INTERVAL_MS } = {}) {
  if (timer) return timer;

  console.log(
    `Background monitoring started (every ${Math.round(intervalMs / 1000)}s).`,
  );
  timer = setInterval(() => {
    runTick().catch((error) =>
      console.error(`[scheduler] tick failed: ${error.message}`),
    );
  }, intervalMs);

  // Do not hold the process open on shutdown.
  if (typeof timer.unref === "function") timer.unref();
  return timer;
}

function stopScheduler() {
  if (!timer) return;
  clearInterval(timer);
  timer = null;
}

module.exports = { startScheduler, stopScheduler, runTick, JOBS };
