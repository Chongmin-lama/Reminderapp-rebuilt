const express = require("express");
const controller = require("../controllers/care-connection.controller");
const {
  requireAuth,
  requireRole,
  requirePasswordChanged,
} = require("../middleware/auth.middleware");

const router = express.Router();

router.use(requireAuth);

// Both participants read their own connections; only a Primary user creates
// them. Resource ownership is then enforced per-relationship in the service.
router.get("/", requirePasswordChanged, controller.listConnections);

router.post(
  "/secondary-users",
  requireRole("primary"),
  requirePasswordChanged,
  controller.createSecondaryUser
);

router.get("/:relationshipId", requirePasswordChanged, controller.getConnection);

// Primary user updating the secondary user's profile details.
router.patch(
  "/:relationshipId/secondary-profile",
  requireRole("primary"),
  requirePasswordChanged,
  controller.updateSecondaryProfile
);

// Owner-controlled: the service refuses this for a Primary caller.
router.patch(
  "/:relationshipId/permissions",
  requireRole("secondary"),
  requirePasswordChanged,
  controller.updatePermissions
);

router.patch("/:relationshipId/status", requirePasswordChanged, controller.updateStatus);

router.post(
  "/:relationshipId/reset-password",
  requireRole("primary"),
  requirePasswordChanged,
  controller.resetSecondaryPassword
);

router.get(
  "/secondary-users/:secondaryUserId/accessibility",
  requirePasswordChanged,
  controller.getAccessibility
);

module.exports = router;
