const service = require("../services/care-connection.service");
const env = require("../config/env");
const {
  validateCreateSecondaryUser,
  validateUpdatePermissions,
  validateConnectionStatusChange,
} = require("../validators/care-connection.validator");
const { validatePassword } = require("../validators/user.validator");
const ApiError = require("../utils/api-error");

function requestContext(req) {
  return { requestId: req.id, ip: req.ip };
}

async function createSecondaryUser(req, res) {
  const input = validateCreateSecondaryUser(req.body, env.defaultTimezone);
  const result = await service.createSecondaryUser(input, req.auth, requestContext(req));
  res.status(201).json({ data: result });
}

async function listConnections(req, res) {
  const connections = await service.listConnections(req.auth);
  res.json({ data: { connections, total: connections.length } });
}

async function getConnection(req, res) {
  const connection = await service.getConnection(req.params.relationshipId, req.auth);
  res.json({ data: { connection } });
}

async function updatePermissions(req, res) {
  const input = validateUpdatePermissions(req.body);
  const result = await service.updatePermissions(
    req.params.relationshipId,
    input,
    req.auth,
    requestContext(req)
  );
  res.json({ data: result });
}

async function updateStatus(req, res) {
  const input = validateConnectionStatusChange(req.body);
  const result = await service.updateStatus(
    req.params.relationshipId,
    input,
    req.auth,
    requestContext(req)
  );
  res.json({ data: result });
}

async function resetSecondaryPassword(req, res) {
  const errors = {};
  const temporaryPassword = validatePassword(
    req.body?.temporaryPassword,
    errors,
    "temporaryPassword"
  );

  if (Object.keys(errors).length) {
    throw new ApiError(400, "VALIDATION_ERROR", "Some fields are invalid.", errors);
  }

  const result = await service.resetSecondaryPassword(
    req.params.relationshipId,
    temporaryPassword,
    req.auth,
    requestContext(req)
  );
  res.json({ data: result });
}

async function getAccessibility(req, res) {
  const accessibility = await service.getAccessibility(req.params.secondaryUserId, req.auth);
  res.json({ data: { accessibility } });
}

async function updateSecondaryProfile(req, res) {
  const result = await service.updateSecondaryProfile(
    req.params.relationshipId,
    req.body,
    req.auth,
    requestContext(req)
  );
  res.json({ data: result });
}

module.exports = {
  createSecondaryUser,
  listConnections,
  getConnection,
  updatePermissions,
  updateStatus,
  resetSecondaryPassword,
  getAccessibility,
  updateSecondaryProfile,
};
