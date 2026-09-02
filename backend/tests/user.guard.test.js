const test = require("node:test");
const assert = require("node:assert/strict");
const { once } = require("node:events");
const { spawnSync } = require("node:child_process");

process.env.NODE_ENV = "test";
process.env.ENABLE_LOCAL_USER_CRUD = "true";
process.env.JWT_ACCESS_SECRET =
  "test-only-secret-that-is-longer-than-thirty-two-characters";

const app = require("../src/app");

/**
 * The user directory used to be gated only by the ENABLE_LOCAL_USER_CRUD env
 * flag, returning 503 USER_API_NOT_PROTECTED while authentication was still
 * "the next backend slice". That placeholder has been replaced by real
 * authentication plus an admin role check, so these tests now assert the
 * stronger guarantee: the flag is irrelevant and identity is what matters.
 */
test("the user directory requires authentication even with local CRUD enabled", async () => {
  assert.equal(
    process.env.ENABLE_LOCAL_USER_CRUD,
    "true",
    "the flag is deliberately on for this test"
  );

  const server = app.listen(0, "127.0.0.1");
  await once(server, "listening");

  try {
    const { port } = server.address();
    const response = await fetch(`http://127.0.0.1:${port}/api/v1/users`);
    const body = await response.json();

    assert.equal(response.status, 401);
    assert.equal(body.error.code, "AUTHENTICATION_REQUIRED");

    // The old escape hatch must be gone entirely.
    assert.notEqual(body.error.code, "USER_API_NOT_PROTECTED");
  } finally {
    await new Promise((resolve, reject) => {
      server.close((error) => (error ? reject(error) : resolve()));
    });
  }
});

test("every user-directory method is protected, not just the list endpoint", async () => {
  const server = app.listen(0, "127.0.0.1");
  await once(server, "listening");

  try {
    const { port } = server.address();
    const base = `http://127.0.0.1:${port}/api/v1/users`;
    const id = "507f1f77bcf86cd799439011";

    const cases = [
      ["POST", `${base}/primary`],
      ["GET", base],
      ["GET", `${base}/${id}`],
      ["PATCH", `${base}/${id}`],
      ["DELETE", `${base}/${id}`],
    ];

    for (const [method, url] of cases) {
      const response = await fetch(url, {
        method,
        headers: { "content-type": "application/json" },
        body: ["POST", "PATCH"].includes(method) ? "{}" : undefined,
      });
      assert.equal(response.status, 401, `${method} ${url} should require auth`);
    }
  } finally {
    await new Promise((resolve, reject) => {
      server.close((error) => (error ? reject(error) : resolve()));
    });
  }
});

test("production refuses the local CRUD override at boot", () => {
  const result = spawnSync(process.execPath, ["-e", 'require("./src/config/env")'], {
    cwd: process.cwd(),
    env: {
      ...process.env,
      NODE_ENV: "production",
      ENABLE_LOCAL_USER_CRUD: "true",
      MONGODB_URI: "mongodb://127.0.0.1:27017/checkin_platform",
    },
    encoding: "utf8",
  });

  assert.notEqual(result.status, 0);
  assert.match(
    result.stderr,
    /ENABLE_LOCAL_USER_CRUD may only be enabled in development or test/
  );
});

test("the API refuses to boot with a weak JWT secret", () => {
  const result = spawnSync(process.execPath, ["-e", 'require("./src/config/env")'], {
    cwd: process.cwd(),
    env: { ...process.env, JWT_ACCESS_SECRET: "too-short" },
    encoding: "utf8",
  });

  assert.notEqual(result.status, 0);
  assert.match(result.stderr, /JWT_ACCESS_SECRET must contain at least 32 characters/);
});
