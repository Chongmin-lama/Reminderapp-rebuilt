const authService = require("../services/auth.service");
const {
  validatePrimaryLogin,
  validateSecondaryLogin,
  validateAdminLogin,
  validateChangePassword,
} = require("../validators/auth.validator");

function requestContext(req) {
  return { requestId: req.id, ip: req.ip };
}

async function loginPrimary(req, res) {
  const input = validatePrimaryLogin(req.body);
  const result = await authService.loginPrimary(input, requestContext(req));
  res.json({ data: result });
}

async function loginSecondary(req, res) {
  const input = validateSecondaryLogin(req.body);
  const result = await authService.loginSecondary(input, requestContext(req));
  res.json({ data: result });
}

async function loginAdmin(req, res) {
  const input = validateAdminLogin(req.body);
  const result = await authService.loginAdmin(input, requestContext(req));
  res.json({ data: result });
}

async function logout(req, res) {
  const result = await authService.logout(req.auth, requestContext(req));
  res.json({ data: result });
}

async function changePassword(req, res) {
  const input = validateChangePassword(req.body);
  const result = await authService.changeOwnPassword(input, req.auth, requestContext(req));
  res.json({ data: result });
}

/**
 * Returns the authenticated user. The mobile app calls this on launch to
 * restore a session from the stored token and to decide which role stack to
 * mount, so role routing is a server decision rather than a client guess.
 */
async function getCurrentUser(req, res) {
  const { toSafeUser } = require("../services/user.service");
  res.json({ data: { user: toSafeUser(req.user) } });
}

module.exports = {
  loginPrimary,
  loginSecondary,
  loginAdmin,
  logout,
  changePassword,
  getCurrentUser,
};
