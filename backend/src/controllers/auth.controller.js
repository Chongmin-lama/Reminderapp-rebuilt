const authService = require("../services/auth.service");
const userService = require("../services/user.service");
const env = require("../config/env");
const {
  validateUnifiedLogin,
  validatePrimaryLogin,
  validateSecondaryLogin,
  validateAdminLogin,
  validateChangePassword,
} = require("../validators/auth.validator");
const { validateUpdateUser } = require("../validators/user.validator");

function requestContext(req) {
  return { requestId: req.id, ip: req.ip };
}

async function loginPrimary(req, res) {
  const input = validatePrimaryLogin(req.body);
  const result = await authService.loginPrimary(input, requestContext(req));
  res.json({ data: result });
}

async function loginUnified(req, res) {
  const input = validateUnifiedLogin(req.body);
  const result = await authService.loginUnified(input, requestContext(req));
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
  const result = await authService.changeOwnPassword(
    input,
    req.auth,
    requestContext(req),
  );
  res.json({ data: result });
}

/**
 * Returns the authenticated user. The mobile app calls this on launch to
 * restore a session from the stored token and to decide which role stack to
 * mount, so role routing is a server decision rather than a client guess.
 */
async function getCurrentUser(req, res) {
  res.json({ data: { user: userService.toSafeUser(req.user) } });
}

async function updateCurrentUser(req, res) {
  const input = validateUpdateUser(req.body, env.defaultTimezone);
  const user = await userService.updateUser(req.auth.userId, input);
  res.json({ data: { user } });
}

module.exports = {
  loginUnified,
  loginPrimary,
  loginSecondary,
  loginAdmin,
  logout,
  changePassword,
  getCurrentUser,
  updateCurrentUser,
};
