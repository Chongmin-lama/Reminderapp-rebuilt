const service = require("../services/admin.service");
const {
  validateListUsersQuery,
  validateStatusChange,
  validateAuditQuery,
} = require("../validators/admin.validator");

function requestContext(req) {
  return { requestId: req.id, ip: req.ip };
}

async function getDashboard(req, res) {
  res.json({ data: await service.getDashboard() });
}

async function listUsers(req, res) {
  const filters = validateListUsersQuery(req.query);
  res.json({ data: await service.listUsers(filters) });
}

async function getUserDetail(req, res) {
  res.json({ data: await service.getUserDetail(req.params.userId) });
}

async function updateUserStatus(req, res) {
  const input = validateStatusChange(req.body);
  const result = await service.updateUserStatus(
    req.params.userId,
    input.status,
    req.auth,
    requestContext(req)
  );
  res.json({ data: result });
}

async function listAuditLog(req, res) {
  const filters = validateAuditQuery(req.query);
  res.json({ data: await service.listAuditLog(filters) });
}

async function getNotificationHealth(req, res) {
  res.json({ data: await service.getNotificationHealth() });
}

async function getSecurityActivity(req, res) {
  res.json({ data: await service.getSecurityActivity() });
}

async function getSystemSettings(req, res) {
  res.json({ data: await service.getSystemSettings() });
}

async function updateSystemSettings(req, res) {
  const result = await service.updateSystemSettings(
    req.body,
    req.auth,
    requestContext(req),
  );
  res.json({ data: result });
}

module.exports = {
  getDashboard,
  listUsers,
  getUserDetail,
  updateUserStatus,
  listAuditLog,
  getNotificationHealth,
  getSecurityActivity,
  getSystemSettings,
  updateSystemSettings,
};
