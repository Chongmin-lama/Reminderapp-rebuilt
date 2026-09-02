const express = require("express");
const rateLimit = require("express-rate-limit");
const controller = require("../controllers/file.controller");
const { requireAuth, requirePasswordChanged } = require("../middleware/auth.middleware");
const { singleFile } = require("../middleware/upload.middleware");

const router = express.Router();

// Uploads are the most expensive endpoint in the API, so they get their own
// tighter limit rather than sharing the general one.
const uploadLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 60,
  standardHeaders: "draft-7",
  legacyHeaders: false,
});

router.use(requireAuth, requirePasswordChanged);

router.post("/", uploadLimiter, singleFile("file"), controller.uploadFile);
router.get("/:assetId", controller.readFile);
router.delete("/:assetId", controller.deleteFile);

module.exports = router;
