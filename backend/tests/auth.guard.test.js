const test = require("node:test");
const assert = require("node:assert/strict");
const { once } = require("node:events");
const jwt = require("jsonwebtoken");

process.env.NODE_ENV = "test";
process.env.JWT_ACCESS_SECRET =
  "test-only-secret-that-is-longer-than-thirty-two-characters";

const app = require("../src/app");

const SECRET = process.env.JWT_ACCESS_SECRET;
const ISSUER = "carecheck-api";
const AUDIENCE = "carecheck-mobile";

async function withServer(run) {
  const server = app.listen(0, "127.0.0.1");
  await once(server, "listening");
  const base = `http://127.0.0.1:${server.address().port}`;
  try {
    return await run(base);
  } finally {
    await new Promise((resolve, reject) => {
      server.close((error) => (error ? reject(error) : resolve()));
    });
  }
}

function signToken(payload, options = {}) {
  return jwt.sign(payload, options.secret || SECRET, {
    algorithm: "HS256",
    subject: options.subject || "507f1f77bcf86cd799439011",
    issuer: options.issuer || ISSUER,
    audience: options.audience || AUDIENCE,
    expiresIn: options.expiresIn || 900,
  });
}

const PROTECTED_ROUTES = [
  ["GET", "/api/v1/auth/me"],
  ["POST", "/api/v1/auth/logout"],
  ["POST", "/api/v1/auth/change-password"],
  ["GET", "/api/v1/users"],
  ["GET", "/api/v1/care-connections"],
  ["POST", "/api/v1/care-connections/secondary-users"],
  ["GET", "/api/v1/tasks"],
  ["POST", "/api/v1/tasks"],
  ["GET", "/api/v1/tasks/occurrences"],
];

test("every protected route rejects a request with no token", async () => {
  await withServer(async (base) => {
    for (const [method, path] of PROTECTED_ROUTES) {
      const response = await fetch(`${base}${path}`, {
        method,
        headers: { "content-type": "application/json" },
        body: method === "GET" ? undefined : "{}",
      });
      const body = await response.json();

      assert.equal(response.status, 401, `${method} ${path} should be 401`);
      assert.equal(body.error.code, "AUTHENTICATION_REQUIRED");
    }
  });
});

test("a token signed with the wrong secret is rejected", async () => {
  await withServer(async (base) => {
    const forged = signToken(
      { role: "admin", ver: 0 },
      { secret: "an-attacker-secret-that-is-also-32-characters-long" }
    );

    const response = await fetch(`${base}/api/v1/users`, {
      headers: { authorization: `Bearer ${forged}` },
    });
    const body = await response.json();

    assert.equal(response.status, 401);
    assert.equal(body.error.code, "INVALID_TOKEN");
  });
});

test("a token with the alg:none attack is rejected", async () => {
  await withServer(async (base) => {
    // Classic JWT downgrade: unsigned token claiming to be an admin.
    const header = Buffer.from(JSON.stringify({ alg: "none", typ: "JWT" })).toString("base64url");
    const payload = Buffer.from(
      JSON.stringify({
        sub: "507f1f77bcf86cd799439011",
        role: "admin",
        ver: 0,
        iss: ISSUER,
        aud: AUDIENCE,
        exp: Math.floor(Date.now() / 1000) + 900,
      })
    ).toString("base64url");

    const response = await fetch(`${base}/api/v1/users`, {
      headers: { authorization: `Bearer ${header}.${payload}.` },
    });

    assert.equal(response.status, 401);
  });
});

test("an expired token is rejected with a distinguishable code", async () => {
  await withServer(async (base) => {
    const expired = jwt.sign({ role: "primary", ver: 0 }, SECRET, {
      algorithm: "HS256",
      subject: "507f1f77bcf86cd799439011",
      issuer: ISSUER,
      audience: AUDIENCE,
      expiresIn: -60,
    });

    const response = await fetch(`${base}/api/v1/care-connections`, {
      headers: { authorization: `Bearer ${expired}` },
    });
    const body = await response.json();

    assert.equal(response.status, 401);
    assert.equal(body.error.code, "TOKEN_EXPIRED");
  });
});

test("a token issued for another audience or issuer is rejected", async () => {
  await withServer(async (base) => {
    for (const options of [{ audience: "some-other-app" }, { issuer: "some-other-issuer" }]) {
      const token = signToken({ role: "primary", ver: 0 }, options);
      const response = await fetch(`${base}/api/v1/tasks`, {
        headers: { authorization: `Bearer ${token}` },
      });
      assert.equal(response.status, 401);
    }
  });
});

test("a malformed authorization header does not crash the API", async () => {
  await withServer(async (base) => {
    for (const header of ["", "Bearer", "Basic abc123", "Bearer ", "Token xyz"]) {
      const response = await fetch(`${base}/api/v1/tasks`, {
        headers: header ? { authorization: header } : {},
      });
      assert.equal(response.status, 401);
    }
  });
});

test("the user directory is admin-only and no longer opens on an env flag", async () => {
  // The previous implementation returned 503 USER_API_NOT_PROTECTED and would
  // have served every user if ENABLE_LOCAL_USER_CRUD were switched on.
  await withServer(async (base) => {
    const response = await fetch(`${base}/api/v1/users`);
    const body = await response.json();

    assert.equal(response.status, 401);
    assert.notEqual(body.error.code, "USER_API_NOT_PROTECTED");
  });
});

test("unknown routes return a clean 404 envelope, not a stack trace", async () => {
  await withServer(async (base) => {
    const response = await fetch(`${base}/api/v1/does-not-exist`);
    const body = await response.json();

    assert.equal(response.status, 404);
    assert.equal(body.error.code, "ROUTE_NOT_FOUND");
    assert.equal(body.error.stack, undefined);
    assert.ok(body.error.requestId);
  });
});

test("health check reports database state without leaking configuration", async () => {
  await withServer(async (base) => {
    const response = await fetch(`${base}/health`);
    const body = await response.json();

    assert.ok([200, 503].includes(response.status));
    assert.equal(typeof body.data.database, "string");
    assert.equal(body.data.mongoUri, undefined);
  });
});
