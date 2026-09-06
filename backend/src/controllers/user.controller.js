const env = require("../config/env");
const userService = require("../services/user.service");
const {
  validateCreatePrimaryUser,
  validateUpdateUser,
  validateListUsersQuery,
} = require("../validators/user.validator");
const {
  validatePrimaryEmailVerification,
} = require("../validators/auth.validator");
const ApiError = require("../utils/api-error");

async function createPrimaryUser(req, res) {
  const input = validateCreatePrimaryUser(req.body, env.defaultTimezone);
  const user = await userService.createPrimaryUser(input);

  res
    .status(201)
    .location(`/api/v1/users/${user.id}`)
    .json({ data: { user, verificationRequired: true } });
}

async function verifyPrimaryEmail(req, res) {
  const input = validatePrimaryEmailVerification(req.body);
  const user = await userService.verifyPrimaryEmail(input);
  res.json({ data: { user } });
}

async function listUsers(req, res) {
  const options = validateListUsersQuery(req.query);
  const result = await userService.listUsers(options);

  res.json({
    data: { users: result.users },
    pagination: result.pagination,
  });
}

async function getUser(req, res) {
  const unknownQueryFields = Object.keys(req.query).filter(
    (field) => field !== "includeDeleted",
  );
  if (unknownQueryFields.length > 0) {
    throw new ApiError(
      400,
      "VALIDATION_ERROR",
      "Some fields are invalid.",
      Object.fromEntries(
        unknownQueryFields.map((field) => [
          field,
          "This field is not allowed.",
        ]),
      ),
    );
  }

  if (
    req.query.includeDeleted !== undefined &&
    !["true", "false"].includes(req.query.includeDeleted)
  ) {
    throw new ApiError(400, "VALIDATION_ERROR", "Some fields are invalid.", {
      includeDeleted: "Use true or false.",
    });
  }

  const user = await userService.getUserById(req.params.userId, {
    includeDeleted: req.query.includeDeleted === "true",
  });
  res.json({ data: { user } });
}

async function updateUser(req, res) {
  const input = validateUpdateUser(req.body, env.defaultTimezone);
  const user = await userService.updateUser(req.params.userId, input);
  res.json({ data: { user } });
}

async function deleteUser(req, res) {
  const user = await userService.deleteUser(req.params.userId);
  res.json({ data: { user } });
}

module.exports = {
  createPrimaryUser,
  verifyPrimaryEmail,
  listUsers,
  getUser,
  updateUser,
  deleteUser,
};
