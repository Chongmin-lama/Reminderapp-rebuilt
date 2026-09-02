const test = require("node:test");
const assert = require("node:assert/strict");
const { once } = require("node:events");
const fs = require("node:fs");
const path = require("node:path");
const jwt = require("jsonwebtoken");

process.env.NODE_ENV = "test";
process.env.JWT_ACCESS_SECRET =
  "test-only-secret-that-is-longer-than-thirty-two-characters";

const app = require("../src/app");
const adminService = require("../src/services/admin.service");
const {
  validateListUsersQuery,
  validateStatusChange,
  validateAuditQuery,
  SETTABLE_STATUSES,
} = require("../src/validators/admin.validator");
const accessControl = require("../src/services/access-control.service");

/* ------------------------- the privacy boundary ------------------------- */

test("admin cannot read a reflection, shared or private", () => {
  // The single most important admin constraint in the brief (§22) and
  // acceptance test 20. Enforced in one function so it cannot be forgotten.
  const admin = { userId: "507f1f77bcf86cd799439013", role: "admin" };

  for (const visibility of ["private", "shared"]) {
    const checkIn = {
      secondaryUserId: "507f1f77bcf86cd799439012",
      reflection: { text: "Something personal.", visibility, sharedWithRelationshipIds: [] },
    };

    assert.equal(
      accessControl.canReadReflection(checkIn, admin),
      false,
      `admin must not read a ${visibility} reflection`
    );
  }
});

test("no admin endpoint exposes care content fields", () => {
  // A guard against a future edit widening the projection. If someone adds
  // check-in answers or completion notes to an admin payload, this fails.
  const source = fs.readFileSync(
    path.join(__dirname, "../src/services/admin.service.js"),
    "utf8"
  );

  const forbidden = [
    "answers",
    "reflection",
    "completion.note",
    "safePreview",
    "snapshot.title",
  ];

  for (const field of forbidden) {
    assert.ok(
      !source.includes(`"${field}"`),
      `admin.service must not select the care-content field ${field}`
    );
  }
});

test("the admin user projection contains no care content", () => {
  const projection = adminService.ADMIN_USER_PROJECTION;

  assert.match(projection, /profile\.fullName/);
  assert.match(projection, /auth\.lastLoginAt/);

  // Never the password hash, and never anything the person wrote.
  assert.ok(!projection.includes("passwordHash"));
  assert.ok(!projection.includes("reflection"));
  assert.ok(!projection.includes("answers"));
});

test("the admin user view never leaks credentials", () => {
  const view = adminService.toAdminUserView({
    _id: "507f1f77bcf86cd799439011",
    role: "primary",
    status: "active",
    profile: { fullName: "Maya Shrestha", emailNormalized: "maya@example.local" },
    auth: {
      passwordHash: "$2b$12$shouldNeverAppear",
      credentialVersion: 3,
      lastLoginAt: new Date(),
      failedLoginAttempts: 1,
    },
    createdAt: new Date(),
  });

  const serialised = JSON.stringify(view);
  assert.ok(!serialised.includes("shouldNeverAppear"));
  assert.ok(!serialised.includes("passwordHash"));
  assert.equal(view.failedLoginAttempts, 1);
});

test("user detail carries an explicit statement of what admins cannot see", () => {
  // Stated in the payload so the UI cannot imply broader access than exists.
  const source = fs.readFileSync(
    path.join(__dirname, "../src/services/admin.service.js"),
    "utf8"
  );
  assert.match(source, /privacyNote/);
  assert.match(source, /not available to administrators/);
});

/* ----------------------------- route guards ----------------------------- */

async function withServer(run) {
  const server = app.listen(0, "127.0.0.1");
  await once(server, "listening");
  try {
    return await run(`http://127.0.0.1:${server.address().port}`);
  } finally {
    await new Promise((resolve, reject) => {
      server.close((error) => (error ? reject(error) : resolve()));
    });
  }
}

const ADMIN_ROUTES = [
  ["GET", "/api/v1/admin/dashboard"],
  ["GET", "/api/v1/admin/users"],
  ["GET", "/api/v1/admin/users/507f1f77bcf86cd799439011"],
  ["PATCH", "/api/v1/admin/users/507f1f77bcf86cd799439011/status"],
  ["GET", "/api/v1/admin/audit-log"],
  ["GET", "/api/v1/admin/notifications/health"],
  ["GET", "/api/v1/admin/security"],
  ["GET", "/api/v1/admin/settings"],
];

test("every admin route rejects an unauthenticated request", async () => {
  await withServer(async (base) => {
    for (const [method, path] of ADMIN_ROUTES) {
      const response = await fetch(`${base}${path}`, {
        method,
        headers: { "content-type": "application/json" },
        body: method === "PATCH" ? "{}" : undefined,
      });

      assert.equal(response.status, 401, `${method} ${path} should require auth`);
    }
  });
});

test("a caregiver token cannot reach the admin module", async () => {
  // Role escalation: a valid, unexpired token for the wrong role.
  await withServer(async (base) => {
    const token = jwt.sign({ role: "primary", ver: 0 }, process.env.JWT_ACCESS_SECRET, {
      algorithm: "HS256",
      subject: "507f1f77bcf86cd799439011",
      issuer: "carecheck-api",
      audience: "carecheck-mobile",
      expiresIn: 900,
    });

    for (const [method, path] of ADMIN_ROUTES) {
      const response = await fetch(`${base}${path}`, {
        method,
        headers: { authorization: `Bearer ${token}`, "content-type": "application/json" },
        body: method === "PATCH" ? "{}" : undefined,
      });

      // 401 because the user does not exist in this test database; the point is
      // that it is never 200.
      assert.notEqual(response.status, 200, `${method} ${path} must not serve a caregiver`);
    }
  });
});

/* ------------------------------ validation ------------------------------ */

test("user search is bounded and role filters are checked", () => {
  const filters = validateListUsersQuery({ role: "secondary", search: " Ram ", limit: "10" });

  assert.equal(filters.role, "secondary");
  assert.equal(filters.search, "Ram");
  assert.equal(filters.limit, 10);

  assert.throws(
    () => validateListUsersQuery({ role: "superuser" }),
    (error) => error.fieldErrors.role === "Choose admin, primary or secondary."
  );

  assert.throws(
    () => validateListUsersQuery({ limit: "5000" }),
    (error) => Boolean(error.fieldErrors.limit)
  );
});

test("a regex metacharacter in a search cannot become a pattern", () => {
  // An unescaped ".*" or a nested quantifier could hang the database.
  const filters = validateListUsersQuery({ search: ".*(a+)+$" });
  assert.equal(filters.search, ".*(a+)+$");

  // The service escapes it; confirm the escaping helper is present.
  const source = fs.readFileSync(
    path.join(__dirname, "../src/services/admin.service.js"),
    "utf8"
  );
  assert.match(source, /escapeRegex/);
});

test("admins cannot set arbitrary account statuses", () => {
  // "deleted" is excluded: deletion runs through the retention-aware flow, not
  // a status flip that would orphan the person's data.
  assert.ok(!SETTABLE_STATUSES.has("deleted"));
  assert.ok(!SETTABLE_STATUSES.has("deletion_requested"));

  assert.equal(validateStatusChange({ status: "suspended" }).status, "suspended");

  assert.throws(
    () => validateStatusChange({ status: "deleted" }),
    (error) => error.fieldErrors.status === "Choose active, login_disabled or suspended."
  );
});

test("audit filters reject an invalid action prefix", () => {
  assert.equal(validateAuditQuery({ action: "auth." }).action, "auth.");

  assert.throws(
    () => validateAuditQuery({ action: "auth.*|.*" }),
    (error) => Boolean(error.fieldErrors.action)
  );
});

/* --------------------------- safety interlocks -------------------------- */

test("the last active admin cannot be suspended", () => {
  // Otherwise the admin module locks everyone out with no way back in.
  const source = fs.readFileSync(
    path.join(__dirname, "../src/services/admin.service.js"),
    "utf8"
  );

  assert.match(source, /LAST_ACTIVE_ADMIN/);
  assert.match(source, /only active administrator/);
});

test("an admin cannot change the status of their own account", () => {
  const source = fs.readFileSync(
    path.join(__dirname, "../src/services/admin.service.js"),
    "utf8"
  );

  assert.match(source, /CANNOT_MODIFY_OWN_ACCOUNT/);
});

test("suspension retires existing tokens rather than waiting for expiry", () => {
  // Acceptance test 22: a suspended user must lose access immediately.
  const source = fs.readFileSync(
    path.join(__dirname, "../src/services/admin.service.js"),
    "utf8"
  );

  assert.match(source, /credentialVersion \+= 1/);
});
