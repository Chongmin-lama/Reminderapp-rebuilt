/**
 * 001-initial-schema.js
 * ---------------------
 * Creates every collection and index for the Collaborative Daily Check-in and
 * Reminder Platform.
 *
 * IMPORTANT CHANGE (Phase 2 refactor)
 * -----------------------------------
 * This script previously declared its own copy of all 15 schemas. Those copies
 * were the ONLY definition in the project -- the running API could not use
 * them, and any edit here silently diverged from what the application actually
 * validated. All schemas now live in `src/models/` and this script simply
 * provisions whatever those models declare, so the migration and the runtime
 * can never drift apart.
 *
 * HOW TO RUN
 * ----------
 * 1. Make sure MongoDB is reachable from the host.
 * 2. From the backend folder, run `npm install` once.
 * 3. Preview changes with `npm run db:check`.
 * 4. Apply additive changes with `npm run db:migrate`.
 *
 * The script is additive and idempotent: it creates missing collections and
 * missing indexes and never drops data. Mongoose validation applies to writes
 * made through these models; this script does not install server-side
 * $jsonSchema validators.
 */

const path = require("node:path");
const dotenv = require("dotenv");
const mongoose = require("mongoose");

dotenv.config({
  path: path.resolve(__dirname, "../../.env"),
  quiet: true,
});

mongoose.set("autoCreate", false);
mongoose.set("autoIndex", false);

const models = require("../../src/models");
const { SystemSettings } = models;

const MONGODB_URI =
  process.env.MONGODB_URI || "mongodb://127.0.0.1:27017/checkin_platform";
const APPLY_CHANGES = process.argv.includes("--apply");
const EXPLICIT_CHECK = process.argv.includes("--check");

const modelList = Object.values(models);

async function collectionExists(collectionName) {
  const matches = await mongoose.connection.db
    .listCollections({ name: collectionName }, { nameOnly: true })
    .toArray();
  return matches.length > 0;
}

async function inspectModel(model) {
  const collectionName = model.collection.collectionName;
  const exists = await collectionExists(collectionName);

  if (!exists) {
    return {
      collectionName,
      exists: false,
      missingIndexes: model.schema.indexes().length,
      extraIndexes: 0,
    };
  }

  const difference = await model.diffIndexes();
  return {
    collectionName,
    exists: true,
    missingIndexes: difference.toCreate.length,
    extraIndexes: difference.toDrop.length,
  };
}

function printPlan(report) {
  for (const item of report) {
    const state = item.exists ? "exists" : "missing";
    const detail = [];
    if (item.missingIndexes) detail.push(`${item.missingIndexes} index(es) to create`);
    if (item.extraIndexes) detail.push(`${item.extraIndexes} unmanaged index(es) present`);
    console.log(
      `- ${item.collectionName}: ${state}${detail.length ? ` (${detail.join(", ")})` : ""}`
    );
  }
}

async function run() {
  await mongoose.connect(MONGODB_URI, { serverSelectionTimeoutMS: 5000 });
  console.log(
    `Connected to MongoDB host ${mongoose.connection.host}, database ${mongoose.connection.name}\n`
  );

  try {
    const report = [];
    for (const model of modelList) {
      report.push(await inspectModel(model));
    }

    if (!APPLY_CHANGES) {
      console.log(
        EXPLICIT_CHECK
          ? "Check mode: no changes will be written.\n"
          : "Dry run (pass --apply to write changes).\n"
      );
      printPlan(report);
      console.log(
        `\n${modelList.length} collections are declared by src/models. ` +
          "Run with --apply to create anything missing."
      );
      return;
    }

    console.log("Applying additive changes...\n");
    printPlan(report);
    console.log("");

    for (const model of modelList) {
      const collectionName = model.collection.collectionName;
      if (!(await collectionExists(collectionName))) {
        await model.createCollection();
        console.log(`Created collection: ${collectionName}`);
      }
      await model.createIndexes();
      console.log(`Indexes ready: ${collectionName}`);
    }

    const seedTime = new Date();
    const settingsResult = await SystemSettings.updateOne(
      { key: "global" },
      { $setOnInsert: { key: "global", createdAt: seedTime, updatedAt: seedTime } },
      { upsert: true, timestamps: false }
    );

    console.log(
      settingsResult.upsertedCount
        ? "\nSeeded the default global system settings document."
        : "\nGlobal system settings document already present."
    );

    console.log(
      `\nAll ${modelList.length} collections and their declared indexes are ready.`
    );
  } finally {
    await mongoose.disconnect();
  }
}

run().catch((error) => {
  console.error(`Migration failed: ${error.message}`);
  process.exitCode = 1;
});
