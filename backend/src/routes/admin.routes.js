const express = require("express");
const controller = require("../controllers/admin.controller");
const {
  requireAuth,
  requireRole,
  requirePasswordChanged,
} = require("../middleware/auth.middleware");

const router = express.Router();

/**
 * Every admin route requires a verified token AND the admin role. There is no
 * env flag or debug switch that opens this router.
 *
 * Note what is NOT here: no endpoint returns check-in answers, reflections,
 * completion notes or notification bodies. An Admin manages the system, not the
 * care relationships inside it.
 */
router.use(requireAuth, requireRole("admin"), requirePasswordChanged);

router.get("/dashboard", controller.getDashboard);

router.get("/users", controller.listUsers);
router.get("/users/:userId", controller.getUserDetail);
router.patch("/users/:userId/status", controller.updateUserStatus);

router.get("/audit-log", controller.listAuditLog);
router.get("/notifications/health", controller.getNotificationHealth);
router.get("/security", controller.getSecurityActivity);
router.get("/settings", controller.getSystemSettings);
router.patch("/settings", controller.updateSystemSettings);

module.exports = router;
