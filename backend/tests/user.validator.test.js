const test = require("node:test");
const assert = require("node:assert/strict");
const {
  validateCreatePrimaryUser,
  validateUpdateUser,
  validateListUsersQuery,
} = require("../src/validators/user.validator");

test("Primary creation normalizes identifiers and supplies the default timezone", () => {
  const result = validateCreatePrimaryUser(
    {
      fullName: "  Asha   Shrestha ",
      phone: "+977 981-234-5678",
      email: " ASHA@Example.COM ",
      password: "Carecheck123",
    },
    "Asia/Kathmandu"
  );

  assert.equal(result.fullName, "Asha Shrestha");
  assert.equal(result.phone, "+9779812345678");
  assert.equal(result.email, "asha@example.com");
  assert.equal(result.timezone, "Asia/Kathmandu");
});

test("Primary creation rejects client-controlled role and weak credentials", () => {
  assert.throws(
    () =>
      validateCreatePrimaryUser(
        {
          role: "admin",
          fullName: "Asha Shrestha",
          phone: "9812345678",
          email: "not-an-email",
          password: "1234",
        },
        "Asia/Kathmandu"
      ),
    (error) => {
      assert.equal(error.code, "VALIDATION_ERROR");
      assert.equal(error.fieldErrors.role, "This field is not allowed.");
      assert.ok(error.fieldErrors.phone);
      assert.ok(error.fieldErrors.email);
      assert.ok(error.fieldErrors.password);
      return true;
    }
  );
});

test("Update validation blocks sensitive fields", () => {
  assert.throws(
    () =>
      validateUpdateUser(
        { fullName: "Updated Name", status: "suspended" },
        "Asia/Kathmandu"
      ),
    (error) => {
      assert.equal(error.code, "VALIDATION_ERROR");
      assert.equal(error.fieldErrors.status, "This field is not allowed.");
      return true;
    }
  );
});

test("Update validation rejects empty changes and empty timezones", () => {
  assert.throws(
    () => validateUpdateUser({ version: 0 }, "Asia/Kathmandu"),
    (error) => error.code === "VALIDATION_ERROR" && Boolean(error.fieldErrors.body)
  );

  assert.throws(
    () => validateUpdateUser({ timezone: "" }, "Asia/Kathmandu"),
    (error) =>
      error.code === "VALIDATION_ERROR" && Boolean(error.fieldErrors.timezone)
  );
});

test("List validation applies pagination defaults and validates filters", () => {
  assert.deepEqual(validateListUsersQuery({}), {
    page: 1,
    limit: 20,
    q: "",
    role: undefined,
    status: undefined,
    sortBy: "createdAt",
    sortOrder: "desc",
    includeDeleted: false,
  });

  assert.throws(
    () => validateListUsersQuery({ limit: "1000" }),
    (error) => error.code === "VALIDATION_ERROR" && Boolean(error.fieldErrors.limit)
  );
});
