const express = require("express");
const controller = require("../controllers/device.controller");
const {
  requireAuth,
  requirePasswordChanged,
} = require("../middleware/auth.middleware");

const router = express.Router();

router.use(requireAuth);

// Registration is allowed before a forced password change: the app registers on
// launch, and blocking that would leave a new Secondary user with no device row
// and therefore no push notifications.
router.post("/", controller.registerDevice);

router.get("/me/accessibility", controller.getMyAccessibility);
router.patch("/me/accessibility", controller.updateMyAccessibility);
router.patch("/me/security", controller.updateMySecurity);

router.get("/", requirePasswordChanged, controller.listDevices);
router.delete("/:deviceId", requirePasswordChanged, controller.revokeDevice);

module.exports = router;
