/**
 * Runs one full monitoring pass and exits.
 *
 * Useful for demonstrating the missed-check-in and missed-task flows to a
 * supervisor without waiting for the scheduler tick, and as the entry point if
 * the jobs are ever moved to an external cron or AWS EventBridge schedule.
 *
 *   npm run jobs:run-once
 */

const { connectDatabase, disconnectDatabase } = require("../src/config/database");
const monitoring = require("../src/services/monitoring.service");
const notificationService = require("../src/services/notification.service");
const { sendExpoPush } = require("../src/services/transports/expo-push.transport");
const { sendEmail } = require("../src/services/transports/email.transport");

async function main() {
  await connectDatabase();

  try {
    const steps = [
      ["Materialise due check-ins", () => monitoring.materialiseDueCheckIns()],
      ["Detect missed check-ins", () => monitoring.detectMissedCheckIns()],
      ["Detect missed tasks", () => monitoring.detectMissedTasks()],
      ["Evaluate activity patterns", () => monitoring.evaluateActivityPatterns()],
      [
        "Deliver queued notifications",
        () =>
          notificationService.processQueuedDeliveries({
            transports: { push: sendExpoPush, email: sendEmail },
          }),
      ],
    ];

    for (const [label, run] of steps) {
      const result = await run();
      console.log(`${label}: ${JSON.stringify(result)}`);
    }
  } finally {
    await disconnectDatabase();
  }
}

main().catch((error) => {
  console.error(`Monitoring pass failed: ${error.message}`);
  process.exitCode = 1;
});
