const express = require("express");
const authController = require("../controllers/auth.controller");
const userController = require("../controllers/user.controller");
const {
  requireAuth,
  requirePasswordChanged,
} = require("../middleware/auth.middleware");
const {
  primaryLoginIpLimiter,
  primaryLoginAccountLimiter,
  primaryRegistrationLimiter,
} = require("../middleware/auth-rate-limit.middleware");

const router = express.Router();

// Credentials and session state must never be cached by a proxy or the client.
router.use((req, res, next) => {
  res.set("cache-control", "no-store");
  res.set("pragma", "no-cache");
  next();
});

/* ---------------------------- public endpoints ---------------------------- */

router.post(
  "/primary/register",
  primaryRegistrationLimiter,
  userController.createPrimaryUser,
);
router.post(
  "/primary/verify-email",
  primaryRegistrationLimiter,
  userController.verifyPrimaryEmail,
);

router.post(
  "/login",
  primaryLoginIpLimiter,
  primaryLoginAccountLimiter,
  authController.loginUnified,
);

router.post(
  "/primary/login",
  primaryLoginIpLimiter,
  primaryLoginAccountLimiter,
  authController.loginPrimary,
);

router.post(
  "/secondary/login",
  primaryLoginIpLimiter,
  authController.loginSecondary,
);

// Admin login is a real credential check against an admin-role account. The
// mobile client previously navigated straight to /admin with no server call at
// all, which was a complete authentication bypass.
router.post(
  "/admin/login",
  primaryLoginIpLimiter,
  primaryLoginAccountLimiter,
  authController.loginAdmin,
);

/* -------------------------- authenticated endpoints ------------------------ */

router.get("/me", requireAuth, authController.getCurrentUser);
router.patch(
  "/me",
  requireAuth,
  requirePasswordChanged,
  authController.updateCurrentUser,
);
router.post("/logout", requireAuth, authController.logout);

// Deliberately NOT behind requirePasswordChanged: a user forced to change a
// temporary password must be able to reach this endpoint.
router.post("/change-password", requireAuth, authController.changePassword);

module.exports = router;
