const express = require("express");
const controller = require("../controllers/user.controller");
const { requireAuth, requireRole } = require("../middleware/auth.middleware");

const router = express.Router();

/**
 * Administrative user directory.
 *
 * This router was previously gated only by the ENABLE_LOCAL_USER_CRUD env flag
 * with the note "authentication and role ownership are the next backend slice".
 * It now requires a verified token AND the admin role on every route.
 *
 * Primary users do NOT manage accounts here -- they manage their own care
 * receivers through /api/v1/care-connections, which is scoped by relationship.
 */
router.use(requireAuth, requireRole("admin"));

router.post("/primary", controller.createPrimaryUser);
router.get("/", controller.listUsers);
router.get("/:userId", controller.getUser);
router.patch("/:userId", controller.updateUser);
router.delete("/:userId", controller.deleteUser);

module.exports = router;
