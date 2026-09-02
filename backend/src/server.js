const app = require("./app");
const env = require("./config/env");
const {
  connectDatabase,
  disconnectDatabase,
} = require("./config/database");
const { startScheduler, stopScheduler } = require("./jobs/scheduler");

async function startServer() {
  await connectDatabase();

  let server;
  try {
    server = await new Promise((resolve, reject) => {
      const instance = app.listen(env.port, env.host);
      const onError = (error) => reject(error);
      instance.once("error", onError);
      instance.once("listening", () => {
        instance.off("error", onError);
        resolve(instance);
      });
    });
  } catch (error) {
    await disconnectDatabase();
    throw error;
  }

  console.log(`CareCheck API listening on http://${env.host}:${env.port}`);

  // Background monitoring: missed check-ins and missed tasks are detected
  // without anyone opening a screen. Disabled during tests.
  if (env.nodeEnv !== "test") {
    startScheduler();
  }

  server.on("error", (error) => {
    console.error(`HTTP server error: ${error.message}`);
    process.exitCode = 1;
  });

  let shuttingDown = false;

  async function shutdown(signal) {
    if (shuttingDown) return;
    shuttingDown = true;
    console.log(`${signal} received; shutting down.`);

    stopScheduler();
    await new Promise((resolve, reject) => {
      server.close((error) => (error ? reject(error) : resolve()));
    });
    await disconnectDatabase();
  }

  process.once("SIGINT", () => {
    shutdown("SIGINT").catch((error) => {
      console.error(error.message);
      process.exitCode = 1;
    });
  });
  process.once("SIGTERM", () => {
    shutdown("SIGTERM").catch((error) => {
      console.error(error.message);
      process.exitCode = 1;
    });
  });

  return server;
}

if (require.main === module) {
  startServer().catch((error) => {
    console.error(`Server failed to start: ${error.message}`);
    process.exitCode = 1;
  });
}

module.exports = { startServer };
