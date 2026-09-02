const express = require("express");
const rateLimit = require("express-rate-limit");
const controller = require("../controllers/report.controller");
const { requireAuth, requirePasswordChanged } = require("../middleware/auth.middleware");

const router = express.Router();

// Report generation reads a month of history and renders a document, so it is
// limited more tightly than ordinary reads.
const reportLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 60,
  standardHeaders: "draft-7",
  legacyHeaders: false,
});

router.use(requireAuth, requirePasswordChanged);

// Both roles may read a report: a caregiver about someone they support, and a
// Secondary user about themselves. Scope is enforced in the service.
router.get("/", reportLimiter, controller.getReport);

module.exports = router;
