const test = require("node:test");
const assert = require("node:assert/strict");
const {
  validatePrimaryLogin,
  validateSecondaryLogin,
} = require("../src/validators/auth.validator");

test("Primary login normalizes an E.164 phone", () => {
  assert.deepEqual(
    validatePrimaryLogin({
      phone: "+977 981-234-5678",
      password: "ExistingPassword1",
    }),
    {
      phone: "+9779812345678",
      password: "ExistingPassword1",
    }
  );
});

test("Primary login rejects unknown fields and malformed input", () => {
  assert.throws(
    () =>
      validatePrimaryLogin({
        phone: "9812345678",
        password: "",
        role: "admin",
      }),
    (error) => {
      assert.equal(error.code, "VALIDATION_ERROR");
      assert.ok(error.fieldErrors.phone);
      assert.ok(error.fieldErrors.password);
      assert.ok(error.fieldErrors.role);
      return true;
    }
  );
});

test("Primary login rejects passwords longer than bcrypt can verify safely", () => {
  assert.throws(
    () =>
      validatePrimaryLogin({
        phone: "+9779812345678",
        password: "x".repeat(73),
      }),
    (error) =>
      error.code === "VALIDATION_ERROR" && Boolean(error.fieldErrors.password)
  );
});

test("Care Receiver login normalizes the username", () => {
  assert.deepEqual(
    validateSecondaryLogin({
      username: " Ram.Receiver ",
      password: "ExistingPassword1",
    }),
    {
      username: "ram.receiver",
      password: "ExistingPassword1",
    }
  );
});

test("Care Receiver login rejects invalid and unknown fields", () => {
  assert.throws(
    () =>
      validateSecondaryLogin({
        username: "x",
        password: "",
        role: "secondary",
      }),
    (error) => {
      assert.equal(error.code, "VALIDATION_ERROR");
      assert.ok(error.fieldErrors.username);
      assert.ok(error.fieldErrors.password);
      assert.ok(error.fieldErrors.role);
      return true;
    }
  );
});
