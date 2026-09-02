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

module.exports = { listNotifications, markRead, markAllRead };
