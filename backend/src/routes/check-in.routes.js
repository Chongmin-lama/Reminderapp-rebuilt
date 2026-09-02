const express = require("express");
const controller = require("../controllers/check-in.controller");
const {
  requireAuth,
  requireRole,
  requirePasswordChanged,
} = require("../middleware/auth.middleware");

const router = express.Router();

router.use(requireAuth, requirePasswordChanged);

// Only the person being supported can submit their own check-in. A caregiver
// checking in on someone's behalf would destroy the meaning of the record.
router.post("/", requireRole("secondary"), controller.submitCheckIn);
router.get("/today", requireRole("secondary"), controller.getToday);

// History is readable by the author, or by a caregiver holding the
// viewCheckInSummary permission. Private reflections are stripped per row.
router.get("/", controller.listCheckIns);

router.get("/status/:secondaryUserId", controller.getStatusSummary);

router.patch(
  "/schedule/:secondaryUserId",
  requireRole("primary"),
  controller.updateSchedule
);

module.exports = router;
