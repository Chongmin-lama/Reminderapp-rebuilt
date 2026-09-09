const test = require("node:test");
const assert = require("node:assert/strict");
const { once } = require("node:events");

const databaseName = `carecheck_taskdelete_test_${process.pid}_${Date.now()}`;
process.env.NODE_ENV = "test";
process.env.ENABLE_LOCAL_USER_CRUD = "true";
process.env.MONGODB_URI = `mongodb://127.0.0.1:27017/${databaseName}`;
process.env.BCRYPT_ROUNDS = "8";
process.env.JWT_ACCESS_SECRET =
  "test-only-secret-that-is-longer-than-thirty-two-characters";

const mongoose = require("mongoose");
const app = require("../src/app");
const {
  connectDatabase,
  disconnectDatabase,
} = require("../src/config/database");
const Task = require("../src/models/task.model");
const TaskOccurrence = require("../src/models/task-occurrence.model");
const MediaAsset = require("../src/models/media-asset.model");

let server;
let baseUrl;
let databaseConnected = false;
let suffixCounter = 0;

async function request(path, options = {}) {
  const response = await fetch(`${baseUrl}${path}`, {
    ...options,
    headers: {
      "content-type": "application/json",
      ...options.headers,
    },
  });
  const body = await response.json();
  return { response, body };
}

test.before(async () => {
  await connectDatabase();
  databaseConnected = true;
  await Task.createCollection();
  await TaskOccurrence.createCollection();
  await MediaAsset.createCollection();

  server = app.listen(0, "127.0.0.1");
  await once(server, "listening");
  const address = server.address();
  baseUrl = `http://127.0.0.1:${address.port}`;
});

test.after(async () => {
  if (server?.listening) {
    await new Promise((resolve, reject) => {
      server.close((error) => (error ? reject(error) : resolve()));
    });
  }

  if (databaseConnected) {
    if (!mongoose.connection.name?.startsWith("carecheck_taskdelete_test_")) {
      throw new Error("Refusing to clean up an unexpected database.");
    }
    await mongoose.connection.dropDatabase();
    await disconnectDatabase();
  }
});

test("bearer token / role guard is required and enforced", async () => {
  const response = await request("/api/v1/tasks/000000000000000000000000", {
    method: "DELETE",
  });

  assert.equal(response.response.status, 401);
});

async function createPrimaryAndRelationship() {
  suffixCounter += 1;
  const suffix = `${String(Date.now()).slice(-7)}${suffixCounter}`;
  const password = "Carecheck123";

  const created = await request("/api/v1/users/primary", {
    method: "POST",
    body: JSON.stringify({
      fullName: "Delete Tester",
      phone: `+97798${suffix}`,
      email: `delete-${suffix}@example.test`,
      password,
    }),
  });
  assert.equal(created.response.status, 201);
  const primaryId = created.body.data.user.id;

  const login = await request("/api/v1/auth/primary/login", {
    method: "POST",
    body: JSON.stringify({ phone: `+97798${suffix}`, password }),
  });
  assert.equal(login.response.status, 200);
  const token = login.body.data.tokens.accessToken;

  const secondaryId = new mongoose.Types.ObjectId();
  const relationshipId = new mongoose.Types.ObjectId();
  await mongoose.connection.collection("careRelationships").insertOne({
    _id: relationshipId,
    primaryUserId: new mongoose.Types.ObjectId(primaryId),
    secondaryUserId: secondaryId,
    status: "active",
    permissions: { manageTasks: true },
  });

  return { primaryId, token, secondaryId, relationshipId };
}

function insertTask({ id, secondaryId, voiceAssetId }) {
  return mongoose.connection.collection("tasks").insertOne({
    _id: id,
    title: "Take the test medicine",
    assignedToUserId: secondaryId,
    state: "active",
    category: "medication",
    priority: "normal",
    requireCompletionImage: false,
    schedule: {
      timezone: "Asia/Kathmandu",
      startLocalDate: "2026-09-01",
      startMinute: 480,
      dueOffsetMinutes: 30,
      recurrence: { frequency: "daily", interval: 1 },
    },
    reminderPolicy: voiceAssetId
      ? { notification: { minutesBefore: [10] }, presentation: { voiceAssetId } }
      : { notification: { minutesBefore: [10] } },
    createdAt: new Date(),
    updatedAt: new Date(),
  });
}

test("a task with no completion history is removed completely", async () => {
  const { primaryId, token, secondaryId } =
    await createPrimaryAndRelationship();
  const taskId = new mongoose.Types.ObjectId();
  const occurrenceId = new mongoose.Types.ObjectId();
  const assetId = new mongoose.Types.ObjectId();

  await insertTask({ id: taskId, secondaryId, voiceAssetId: assetId });
  await mongoose.connection.collection("taskOccurrences").insertOne({
    _id: occurrenceId,
    taskId,
    assignedToUserId: secondaryId,
    localDate: "2026-09-09",
    scheduledStartAt: new Date(),
    dueAt: new Date(),
    state: "scheduled",
  });
  await mongoose.connection.collection("mediaAssets").insertOne({
    _id: assetId,
    ownerUserId: new mongoose.Types.ObjectId(primaryId),
    relationshipId: null,
    status: "ready",
    purpose: "voice_reminder",
    storageKey: `test/voice-${taskId}.m4a`,
    mimeType: "audio/mp4",
    sizeBytes: 1234,
    createdAt: new Date(),
  });

  const result = await request(`/api/v1/tasks/${taskId}`, {
    method: "DELETE",
    headers: { authorization: `Bearer ${token}` },
  });

  assert.equal(result.response.status, 200);
  assert.equal(result.body.data.deleted, true);
  assert.equal(result.body.data.archived, false);

  assert.equal(await Task.findById(taskId), null);
  assert.equal(
    await mongoose.connection
      .collection("taskOccurrences")
      .countDocuments({ taskId }),
    0,
  );
  const asset = await MediaAsset.findById(assetId);
  assert.equal(asset.status, "deleted");
});

test("a task with recorded history is archived, not erased", async () => {
  const { token, secondaryId } = await createPrimaryAndRelationship();
  const taskId = new mongoose.Types.ObjectId();
  const completedId = new mongoose.Types.ObjectId();
  const futureId = new mongoose.Types.ObjectId();

  await insertTask({ id: taskId, secondaryId });

  const now = new Date();
  const future = new Date(now.getTime() + 86400000);
  await Promise.all([
    mongoose.connection.collection("taskOccurrences").insertOne({
      _id: completedId,
      taskId,
      assignedToUserId: secondary,
      localDate: "2026-09-08",
      scheduledStartAt: now,
      dueAt: now,
      state: "completed",
      completion: { completedAt: now, timing: "on_time" },
    }),
    mongoose.connection.collection("taskOccurrences").insertOne({
      _id: futureId,
      taskId,
      assignedToUserId: secondary,
      localDate: "2026-09-10",
      scheduledStartAt: future,
      dueAt: future,
      state: "scheduled",
    }),
  ]);

  const result = await request(`/api/v1/tasks/${taskId}`, {
    method: "DELETE",
    headers: { authorization: `Bearer ${token}` },
  });

  assert.equal(result.response.status, 200);
  assert.equal(result.body.data.deleted, false);
  assert.equal(result.body.data.archived, true);

  const storedTask = await Task.findById(taskId);
  assert.equal(storedTask.state, "archived");
  assert.ok(storedTask.archivedAt);

  const completed = await mongoose.connection
    .collection("taskOccurrences")
    .findOne({ _id: completedId });
  assert.equal(completed.state, "completed");

  const futureOccurrence = await mongoose.connection
    .collection("taskOccurrences")
    .findOne({ _id: futureId });
  assert.equal(futureOccurrence.state, "cancelled");
});

test("a caregiver outside the relationship cannot delete the task", async () => {
  const stranger = await createPrimaryAndRelationship();
  const taskId = new mongoose.Types.ObjectId();

  await insertTask({
    id: taskId,
    secondaryId: stranger.secondaryId,
    voiceAssetId: null,
  });

  const result = await request(`/api/v1/tasks/${taskId}`, {
    method: "DELETE",
    headers: { authorization: `Bearer ${stranger.token}` },
  });
  assert.equal(result.response.status, 404);
  assert.equal(await Task.findById(taskId) !== null, true);
});