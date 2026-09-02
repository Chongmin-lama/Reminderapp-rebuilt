const express = require("express");
const controller = require("../controllers/dashboard.controller");
const {
  requireAuth,
  requireRole,
  requirePasswordChanged,
} = require("../middleware/auth.middleware");

const router = express.Router();

router.use(requireAuth, requirePasswordChanged);

// The two dashboards are deliberately separate endpoints rather than one shaped
// by role: the caregiver view is information-dense and the Secondary view is
// intentionally minimal, and they should be free to diverge.
router.get("/caregiver", requireRole("primary"), controller.getCaregiverDashboard);
router.get("/home", requireRole("secondary"), controller.getSecondaryHome);

module.exports = router;
