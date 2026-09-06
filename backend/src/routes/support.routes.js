const express = require("express");
const { requireAuth, requirePasswordChanged } = require("../middleware/auth.middleware");
const SupportTicket = require("../models/support-ticket.model");
const crypto = require("node:crypto");
const ApiError = require("../utils/api-error");

const router = express.Router();

router.use(requireAuth, requirePasswordChanged);

const VALID_CATEGORIES = [
  "account",
  "login_problem",
  "task_problem",
  "notification_problem",
  "privacy_complaint",
  "unknown_connection",
  "misuse",
  "technical",
  "other",
];

/**
 * POST /api/v1/support
 * Submits a help request. Returns the ticket reference so the user can quote
 * it in follow-up messages.
 */
router.post("/", async (req, res) => {
  const body = req.body;

  const errors = {};
  if (!body || typeof body.message !== "string" || body.message.trim().length < 10) {
    errors.message = "Write at least 10 characters describing the problem.";
  }
  if (body.message && body.message.length > 1000) {
    errors.message = "Use 1000 characters or fewer.";
  }

  const category = VALID_CATEGORIES.includes(body.category) ? body.category : "other";

  if (Object.keys(errors).length) {
    throw new ApiError(400, "VALIDATION_ERROR", "Some fields are invalid.", errors);
  }

  const reference = `SUP-${crypto.randomInt(1000, 100000)}`;

  const ticket = await SupportTicket.create({
    reference,
    requesterUserId: req.auth.userId,
    category,
    message: body.message.trim(),
    status: "open",
  });

  res.status(201).json({
    data: {
      reference: ticket.reference,
      category: ticket.category,
      status: ticket.status,
      createdAt: ticket.createdAt,
    },
  });
});

module.exports = router;
