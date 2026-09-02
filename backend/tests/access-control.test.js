const test = require("node:test");
const assert = require("node:assert/strict");

process.env.NODE_ENV = "test";
process.env.JWT_ACCESS_SECRET =
  "test-only-secret-that-is-longer-than-thirty-two-characters";

const accessControl = require("../src/services/access-control.service");

const PRIMARY = "507f1f77bcf86cd799439011";
const SECONDARY = "507f1f77bcf86cd799439012";
const STRANGER = "507f1f77bcf86cd799439013";
const RELATIONSHIP = "507f1f77bcf86cd799439099";

function relationship(overrides = {}) {
  return {
    _id: RELATIONSHIP,
    primaryUserId: PRIMARY,
    secondaryUserId: SECONDARY,
    status: "active",
    permissions: {
      viewTaskStatus: true,
      viewCompletionNotes: true,
      viewCheckInSummary: true,
      manageCredentials: false,
    },
    ...overrides,
  };
}

test("a caregiver in the relationship is allowed through", () => {
  const result = accessControl.assertParticipant(relationship(), {
    userId: PRIMARY,
    role: "primary",
  });
  assert.equal(result.isPrimary, true);
  assert.equal(result.isSecondary, false);
});

test("a user outside the relationship is refused as 404, not 403", () => {
  // 403 would confirm the record exists and leak that another care network
  // does. Probing must be indistinguishable from a non-existent resource.
  assert.throws(
    () => accessControl.assertParticipant(relationship(), { userId: STRANGER, role: "primary" }),
    (error) => error.status === 404 && error.code === "RESOURCE_NOT_FOUND"
  );
});

test("a revoked connection is refused as 404", () => {
  assert.throws(
    () =>
      accessControl.assertParticipant(relationship({ status: "revoked" }), {
        userId: PRIMARY,
        role: "primary",
      }),
    (error) => error.status === 404
  );
});

test("a paused connection is refused with a distinct, recoverable error", () => {
  assert.throws(
    () =>
      accessControl.assertParticipant(relationship({ status: "paused" }), {
        userId: PRIMARY,
        role: "primary",
      }),
    (error) => error.status === 409 && error.code === "CONNECTION_PAUSED"
  );
});

test("an unconfirmed connection cannot be used yet", () => {
  assert.throws(
    () =>
      accessControl.assertParticipant(relationship({ status: "pending_consent" }), {
        userId: PRIMARY,
        role: "primary",
      }),
    (error) => error.status === 409 && error.code === "CONNECTION_NOT_CONFIRMED"
  );
});

test("a caregiver is refused a permission the supported person did not grant", () => {
  assert.throws(
    () =>
      accessControl.assertParticipant(relationship(), {
        userId: PRIMARY,
        role: "primary",
      }, { permission: "manageCredentials" }),
    (error) => error.status === 403 && error.code === "PERMISSION_NOT_GRANTED"
  );
});

test("the supported person is never limited by permission flags on their own data", () => {
  // Permissions constrain the caregiver's view, never the owner's access.
  const result = accessControl.assertParticipant(
    relationship(),
    { userId: SECONDARY, role: "secondary" },
    { permission: "manageCredentials" }
  );
  assert.equal(result.isSecondary, true);
});

/* ----------------------- private reflection visibility ---------------------- */

function checkIn(visibility, sharedWith = []) {
  return {
    secondaryUserId: SECONDARY,
    reflection: { text: "A private note.", visibility, sharedWithRelationshipIds: sharedWith },
  };
}

test("the author can always read their own reflection", () => {
  assert.equal(
    accessControl.canReadReflection(checkIn("private"), { userId: SECONDARY, role: "secondary" }),
    true
  );
});

test("acceptance test 19: a private reflection is hidden from the caregiver", () => {
  assert.equal(
    accessControl.canReadReflection(
      checkIn("private"),
      { userId: PRIMARY, role: "primary" },
      relationship()
    ),
    false
  );
});

test("acceptance test 20: Admin cannot read a reflection even when shared", () => {
  assert.equal(
    accessControl.canReadReflection(checkIn("shared"), { userId: STRANGER, role: "admin" }),
    false
  );
  assert.equal(
    accessControl.canReadReflection(checkIn("private"), { userId: STRANGER, role: "admin" }),
    false
  );
});

test("a shared reflection reaches the caregiver it was shared with", () => {
  assert.equal(
    accessControl.canReadReflection(
      checkIn("shared", [RELATIONSHIP]),
      { userId: PRIMARY, role: "primary" },
      relationship()
    ),
    true
  );
});

test("a reflection shared with one caregiver is not readable by another", () => {
  const otherRelationship = relationship({ _id: "507f1f77bcf86cd799439098" });
  assert.equal(
    accessControl.canReadReflection(
      checkIn("shared", [RELATIONSHIP]),
      { userId: PRIMARY, role: "primary" },
      otherRelationship
    ),
    false
  );
});
