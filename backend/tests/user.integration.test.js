const test = require("node:test");
const assert = require("node:assert/strict");
const { once } = require("node:events");

const databaseName = `carecheck_users_test_${process.pid}_${Date.now()}`;
process.env.NODE_ENV = "test";
process.env.ENABLE_LOCAL_USER_CRUD = "true";
process.env.MONGODB_URI = `mongodb://127.0.0.1:27017/${databaseName}`;
process.env.BCRYPT_ROUNDS = "8";
process.env.JWT_ACCESS_SECRET =
  "test-only-secret-that-is-longer-than-thirty-two-characters";

const bcrypt = require("bcryptjs");
const mongoose = require("mongoose");
const app = require("../src/app");
const {
  connectDatabase,
  disconnectDatabase,
} = require("../src/config/database");
const User = require("../src/models/user.model");

let server;
let baseUrl;
let databaseConnected = false;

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
  await User.createCollection();
  await User.createIndexes();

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
    if (!mongoose.connection.name?.startsWith("carecheck_users_test_")) {
      throw new Error("Refusing to clean up an unexpected database.");
    }
    await mongoose.connection.dropDatabase();
    await disconnectDatabase();
  }
});

test("User CRUD lifecycle hashes passwords and returns only safe data", async () => {
  const suffix = String(Date.now()).slice(-8);
  const password = "Carecheck123";

  const primaryCreate = await request("/api/v1/users/primary", {
    method: "POST",
    body: JSON.stringify({
      fullName: "Asha Shrestha",
      phone: `+97798${suffix}`,
      email: `asha-${suffix}@example.test`,
      password,
    }),
  });

  assert.equal(primaryCreate.response.status, 201);
  const primary = primaryCreate.body.data.user;
  assert.equal(primary.role, "primary");
  assert.equal(primary.profile.timezone, "Asia/Kathmandu");
  assert.equal(JSON.stringify(primaryCreate.body).includes("passwordHash"), false);
  assert.equal(JSON.stringify(primaryCreate.body).includes(password), false);

  const storedPrimary = await User.findById(primary.id)
    .select("+auth.passwordHash")
    .lean();
  assert.notEqual(storedPrimary.auth.passwordHash, password);
  assert.equal(await bcrypt.compare(password, storedPrimary.auth.passwordHash), true);

  const duplicate = await request("/api/v1/users/primary", {
    method: "POST",
    body: JSON.stringify({
      fullName: "Another Person",
      phone: `+97798${suffix}`,
      email: `another-${suffix}@example.test`,
      password,
    }),
  });
  assert.equal(duplicate.response.status, 409);
  assert.equal(duplicate.body.error.code, "DUPLICATE_USER_IDENTIFIER");

  const list = await request("/api/v1/users?role=primary&page=1&limit=10");
  assert.equal(list.response.status, 200);
  assert.equal(list.body.pagination.total, 1);
  assert.equal(list.body.data.users[0].id, primary.id);

  const get = await request(`/api/v1/users/${primary.id}`);
  assert.equal(get.response.status, 200);
  assert.equal(get.body.data.user.profile.fullName, "Asha Shrestha");
  assert.ok(get.response.headers.get("x-request-id"));

  const versionConflict = await request(`/api/v1/users/${primary.id}`, {
    method: "PATCH",
    body: JSON.stringify({ fullName: "Stale Name", version: 999 }),
  });
  assert.equal(versionConflict.response.status, 409);
  assert.equal(versionConflict.body.error.code, "VERSION_CONFLICT");

  const protectedField = await request(`/api/v1/users/${primary.id}`, {
    method: "PATCH",
    body: JSON.stringify({ status: "suspended" }),
  });
  assert.equal(protectedField.response.status, 400);
  assert.ok(protectedField.body.error.fieldErrors.status);

  const update = await request(`/api/v1/users/${primary.id}`, {
    method: "PATCH",
    body: JSON.stringify({
      fullName: "Asha K. Shrestha",
      version: primary.version,
    }),
  });
  assert.equal(update.response.status, 200);
  assert.equal(update.body.data.user.profile.fullName, "Asha K. Shrestha");
  assert.equal(update.body.data.user.version, primary.version + 1);

  const relatedSecondaryId = new mongoose.Types.ObjectId();
  const relationshipId = new mongoose.Types.ObjectId();
  const deviceId = new mongoose.Types.ObjectId();
  const taskId = new mongoose.Types.ObjectId();
  const now = new Date();

  await Promise.all([
    mongoose.connection.collection("devices").insertOne({
      _id: deviceId,
      userId: new mongoose.Types.ObjectId(primary.id),
      installationId: `test-device-${suffix}`,
      platform: "android",
      status: "active",
      createdAt: now,
      updatedAt: now,
    }),
    mongoose.connection.collection("authSessions").insertOne({
      userId: new mongoose.Types.ObjectId(primary.id),
      deviceId,
      refreshTokenHash: `test-token-${suffix}`,
      tokenFamilyId: `test-family-${suffix}`,
      credentialVersion: 0,
      issuedAt: now,
      expiresAt: new Date(now.getTime() + 60_000),
      createdAt: now,
      updatedAt: now,
    }),
    mongoose.connection.collection("careRelationships").insertOne({
      _id: relationshipId,
      primaryUserId: new mongoose.Types.ObjectId(primary.id),
      secondaryUserId: relatedSecondaryId,
      status: "active",
      consent: { policyVersion: "test" },
      createdAt: now,
      updatedAt: now,
    }),
    mongoose.connection.collection("tasks").insertOne({
      _id: taskId,
      relationshipId,
      state: "active",
      createdAt: now,
      updatedAt: now,
    }),
    mongoose.connection.collection("taskOccurrences").insertOne({
      taskId,
      relationshipId,
      assignedToUserId: relatedSecondaryId,
      state: "scheduled",
      createdAt: now,
      updatedAt: now,
    }),
    mongoose.connection.collection("checkInSchedules").insertOne({
      secondaryUserId: relatedSecondaryId,
      managedByRelationshipId: relationshipId,
      enabled: true,
      createdAt: now,
      updatedAt: now,
    }),
  ]);

  const removal = await request(`/api/v1/users/${primary.id}`, {
    method: "DELETE",
  });
  assert.equal(removal.response.status, 200);
  assert.equal(removal.body.data.user.status, "deleted");
  assert.ok(removal.body.data.user.deletion.purgeAt);

  const [device, session, relationship, taskRow, occurrence, schedule] =
    await Promise.all([
      mongoose.connection.collection("devices").findOne({ _id: deviceId }),
      mongoose.connection
        .collection("authSessions")
        .findOne({ deviceId }),
      mongoose.connection
        .collection("careRelationships")
        .findOne({ _id: relationshipId }),
      mongoose.connection.collection("tasks").findOne({ _id: taskId }),
      mongoose.connection
        .collection("taskOccurrences")
        .findOne({ taskId }),
      mongoose.connection
        .collection("checkInSchedules")
        .findOne({ managedByRelationshipId: relationshipId }),
    ]);
  assert.equal(device.status, "revoked");
  assert.equal(session.revokeReason, "security");
  assert.equal(relationship.status, "revoked");
  assert.equal(taskRow.state, "archived");
  assert.equal(occurrence.state, "cancelled");
  assert.equal(schedule.enabled, false);

  const hiddenDeletedUser = await request(`/api/v1/users/${primary.id}`);
  assert.equal(hiddenDeletedUser.response.status, 404);

  const includedDeletedUser = await request(
    `/api/v1/users/${primary.id}?includeDeleted=true`
  );
  assert.equal(includedDeletedUser.response.status, 200);
  assert.equal(includedDeletedUser.body.data.user.status, "deleted");

  const hiddenDeletedList = await request("/api/v1/users?status=deleted");
  assert.equal(hiddenDeletedList.response.status, 400);
  assert.equal(hiddenDeletedList.body.error.code, "INCLUDE_DELETED_REQUIRED");

  const deletedList = await request(
    "/api/v1/users?status=deleted&includeDeleted=true"
  );
  assert.equal(deletedList.response.status, 200);
  assert.equal(deletedList.body.pagination.total, 1);

  const repeatedRemoval = await request(`/api/v1/users/${primary.id}`, {
    method: "DELETE",
  });
  assert.equal(repeatedRemoval.response.status, 200);
  assert.equal(repeatedRemoval.body.data.user.status, "deleted");

  const oversized = await request("/api/v1/users/primary", {
    method: "POST",
    body: JSON.stringify({ padding: "x".repeat(101 * 1024) }),
  });
  assert.equal(oversized.response.status, 413);
  assert.equal(oversized.body.error.code, "PAYLOAD_TOO_LARGE");
});
