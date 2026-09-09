const service = require("../services/notification.service");
const { parsePositiveInteger, throwIfErrors } = require("../validators/user.validator");
const accessControl = require("../services/access-control.service");

async function listNotifications(req, res) {
  const errors = {};
  const limit = parsePositiveInteger(req.query.limit, 30, { min: 1, max: 100, field: "limit" }, errors);
  const offset = parsePositiveInteger(req.query.offset, 0, { min: 0, max: 100000, field: "offset" }, errors);
  throwIfErrors(errors);

  const result = await service.listForRecipient(req.auth.userId, {
    limit,
    offset,
    unreadOnly: req.query.unreadOnly === "true",
  });

  res.json({ data: result });
}

async function markRead(req, res) {
  const notification = await service.markRead(req.params.notificationId, req.auth.userId);

  // A notification belonging to someone else is indistinguishable from one that
  // does not exist.
  if (!notification) accessControl.denyAsNotFound();

  res.json({ data: { notification: service.toNotificationView(notification) } });
}

async function markAllRead(req, res) {
  const result = await service.markAllRead(req.auth.userId);
  res.json({ data: result });
}

async function unreadCount(req, res) {
  const unreadCount = await service.getUnreadCount(req.auth.userId);
  res.json({ data: { unreadCount } });
}

async function clearAll(req, res) {
  const result = await service.clearAll(req.auth.userId);
  res.json({ data: result });
}

async function sendSupportMessage(req, res) {
  const body = req.body;
  if (!body || typeof body.message !== "string" || !body.message.trim()) {
    const ApiError = require("../utils/api-error");
    throw new ApiError(400, "VALIDATION_ERROR", "Some fields are invalid.", {
      message: "A non-empty message is required.",
    });
  }
  if (body.message.trim().length > 120) {
    const ApiError = require("../utils/api-error");
    throw new ApiError(400, "VALIDATION_ERROR", "Some fields are invalid.", {
      message: "Message must be 120 characters or fewer.",
    });
  }

  if (req.auth.role !== "primary") {
    const ApiError = require("../utils/api-error");
    throw new ApiError(403, "FORBIDDEN", "Only caregivers can send support messages.");
  }

  const result = await service.sendSupportMessage(
    req.auth.userId,
    body.secondaryUserId,
    body.message.trim(),
  );
  res.status(201).json({ data: result });
}

module.exports = { listNotifications, markRead, markAllRead, unreadCount, clearAll, sendSupportMessage };
