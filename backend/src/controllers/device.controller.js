const service = require("../services/device.service");
const {
  validateRegisterDevice,
  validateAccessibilityUpdate,
  validateSecurityUpdate,
} = require("../validators/device.validator");
const { validateObjectId } = require("../validators/task.validator");
const ApiError = require("../utils/api-error");

function requestContext(req) {
  return { requestId: req.id, ip: req.ip };
}

async function registerDevice(req, res) {
  const input = validateRegisterDevice(req.body);
  const result = await service.registerDevice(
    input,
    req.auth,
    requestContext(req),
  );
  res.status(201).json({ data: result });
}

async function getMyAccessibility(req, res) {
  res.json({ data: await service.getMyAccessibility(req.auth) });
}

async function updateMyAccessibility(req, res) {
  const input = validateAccessibilityUpdate(req.body);
  const result = await service.updateMyAccessibility(
    input,
    req.auth,
    requestContext(req),
  );
  res.json({ data: result });
}

async function updateMySecurity(req, res) {
  const input = validateSecurityUpdate(req.body);
  const result = await service.updateMySecurity(
    input,
    req.auth,
    requestContext(req),
  );
  res.json({ data: result });
}

async function listDevices(req, res) {
  const errors = {};
  const userId = validateObjectId(req.query.userId, "userId", errors, {
    required: false,
  });
  if (Object.keys(errors).length) {
    throw new ApiError(
      400,
      "VALIDATION_ERROR",
      "Some fields are invalid.",
      errors,
    );
  }

  res.json({ data: await service.listDevices(userId, req.auth) });
}

async function revokeDevice(req, res) {
  const result = await service.revokeDevice(
    req.params.deviceId,
    req.auth,
    requestContext(req),
  );
  res.json({ data: result });
}

module.exports = {
  registerDevice,
  getMyAccessibility,
  updateMyAccessibility,
  updateMySecurity,
  listDevices,
  revokeDevice,
};
