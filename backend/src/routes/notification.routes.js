const express = require("express");
const controller = require("../controllers/notification.controller");
const { requireAuth, requirePasswordChanged } = require("../middleware/auth.middleware");

const router = express.Router();

// Every role has an inbox, and each one only ever sees its own: the recipient
// id comes from the verified token, never from the request.
router.use(requireAuth, requirePasswordChanged);

router.get("/", controller.listNotifications);
router.get("/unread-count", controller.unreadCount);
router.post("/read-all", controller.markAllRead);
router.delete("/", controller.clearAll);
router.post("/:notificationId/read", controller.markRead);
router.post("/support-message", controller.sendSupportMessage);

module.exports = router;
