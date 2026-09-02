const test = require("node:test");
const assert = require("node:assert/strict");
const { once } = require("node:events");

const databaseName = `carecheck_auth_test_${process.pid}_${Date.now()}`;
process.env.NODE_ENV = "test";
process.env.ENABLE_LOCAL_USER_CRUD = "false";
process.env.MONGODB_URI = `mongodb://127.0.0.1:27017/${databaseName}`;
process.env.BCRYPT_ROUNDS = "8";
process.env.JWT_ACCESS_SECRET = "test-only-secret-that-is-longer-than-thirty-two-characters";
process.env.LOGIN_IP_LIMIT = "100";
process.env.LOGIN_ACCOUNT_LIMIT = "100";
process.env.LOGIN_MAX_FAILURES = "3";
process.env.LOGIN_LOCK_MINUTES = "1";
process.env.REGISTRATION_IP_LIMIT = "2";

const mongoose = require("mongoose");
const app = require("../src/app");
const {
  connectDatabase,
  disconnectDatabase,
} = require("../src/config/database");
const User = require("../src/models/user.model");
const { verifyAccessToken } = require("../src/utils/access-token");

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
  baseUrl = `http://127.0.0.1:${server.address().port}`;
});

test.after(async () => {
  if (server?.listening) {
    await new Promise((resolve, reject) => {
      server.close((error) => (error ? reject(error) : resolve()));
    });
  }

  if (databaseConnected) {
    if (!mongoose.connection.name?.startsWith("carecheck_auth_test_")) {
      throw new Error("Refusing to clean up an unexpected database.");
    }
    await mongoose.connection.dropDatabase();
    await disconnectDatabase();
  }
});

test("Primary registration and login use real credentials and a safe access token", async () => {
  const suffix = String(Date.now()).slice(-8);
  const phone = `+97798${suffix}`;
  const password = "Carecheck123";

  const registration = await request("/api/v1/auth/primary/register", {
    method: "POST",
    body: JSON.stringify({
      fullName: "Asha Shrestha",
      phone,
      email: `asha-${suffix}@example.test`,
      password,
    }),
  });
  assert.equal(registration.response.status, 201);
  assert.equal(registration.body.data.user.role, "primary");

  const secondRegistration = await request("/api/v1/auth/primary/register", {
    method: "POST",
    body: JSON.stringify({
      fullName: "Second Primary",
      phone: `+97796${suffix}`,
      email: `second-${suffix}@example.test`,
      password,
    }),
  });
  assert.equal(secondRegistration.response.status, 201);

  const registrationLimited = await request("/api/v1/auth/primary/register", {
    method: "POST",
    body: JSON.stringify({
      fullName: "Third Primary",
      phone: `+97795${suffix}`,
      email: `third-${suffix}@example.test`,
      password,
    }),
  });
  assert.equal(registrationLimited.response.status, 429);
  assert.equal(
    registrationLimited.body.error.code,
    "REGISTRATION_RATE_LIMITED"
  );

  const unknownPhone = await request("/api/v1/auth/primary/login", {
    method: "POST",
    body: JSON.stringify({ phone: `+97797${suffix}`, password: "WrongPass1" }),
  });
  const wrongPassword = await request("/api/v1/auth/primary/login", {
    method: "POST",
    body: JSON.stringify({ phone, password: "WrongPass1" }),
  });
  assert.equal(unknownPhone.response.status, 401);
  assert.equal(wrongPassword.response.status, 401);
  assert.equal(unknownPhone.body.error.code, "INVALID_CREDENTIALS");
  assert.equal(wrongPassword.body.error.code, "INVALID_CREDENTIALS");
  assert.equal(unknownPhone.body.error.message, wrongPassword.body.error.message);

  const login = await request("/api/v1/auth/primary/login", {
    method: "POST",
    body: JSON.stringify({ phone, password }),
  });
  assert.equal(login.response.status, 200);
  assert.equal(login.response.headers.get("cache-control"), "no-store");
  assert.ok(login.response.headers.get("x-request-id"));
  assert.equal(login.body.data.user.role, "primary");
  assert.equal(JSON.stringify(login.body).includes("passwordHash"), false);
  assert.equal(JSON.stringify(login.body).includes(password), false);

  const claims = verifyAccessToken(login.body.data.tokens.accessToken);
  assert.equal(claims.sub, registration.body.data.user.id);
  assert.equal(claims.role, "primary");
  assert.equal(claims.ver, 0);
  assert.ok(claims.exp - claims.iat <= 900);

  const savedUser = await User.findById(registration.body.data.user.id).lean();
  assert.ok(savedUser.auth.lastLoginAt);
  assert.equal(savedUser.auth.failedLoginAttempts, 0);

  for (let attempt = 0; attempt < 3; attempt += 1) {
    const failure = await request("/api/v1/auth/primary/login", {
      method: "POST",
      body: JSON.stringify({ phone, password: "WrongPass1" }),
    });
    assert.equal(failure.response.status, 401);
  }

  const locked = await request("/api/v1/auth/primary/login", {
    method: "POST",
    body: JSON.stringify({ phone, password }),
  });
  assert.equal(locked.response.status, 429);
  assert.equal(locked.body.error.code, "LOGIN_TEMPORARILY_LOCKED");
  assert.ok(Number(locked.response.headers.get("retry-after")) >= 1);

  const audits = await mongoose.connection
    .collection("auditLogs")
    .find({ action: "auth.primary_login" })
    .toArray();
  assert.ok(audits.some((entry) => entry.result === "success"));
  assert.ok(audits.some((entry) => entry.result === "denied"));
  assert.ok(
    audits
      .filter((entry) => entry.result === "denied")
      .every((entry) => entry.actorRole === "system" && !entry.actorUserId)
  );
  const serializedAudits = JSON.stringify(audits);
  assert.equal(serializedAudits.includes(phone), false);
  assert.equal(serializedAudits.includes(password), false);
  assert.equal(serializedAudits.includes(login.body.data.tokens.accessToken), false);
});
