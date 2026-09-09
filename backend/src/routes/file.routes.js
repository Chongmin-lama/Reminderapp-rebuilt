const express = require("express");
const rateLimit = require("express-rate-limit");
const env = require("../config/env");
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

// Base64 uploads arrive as JSON and are ~4/3 the size of the raw bytes, so the
// route needs its own parser: the global 100 KB JSON limit would reject any
// real photo. Multipart requests are left for multer below.
const base64UploadLimit =
  Math.ceil(Math.max(env.maxImageBytes, env.maxAudioBytes) * 1.5) + 1024 * 1024;
const base64JsonParser = express.json({ limit: base64UploadLimit, strict: true });

router.use(requireAuth, requirePasswordChanged);

router.post(
  "/",
  uploadLimiter,
  base64JsonParser,
  singleFile("file"),
  controller.uploadFile,
);
router.get("/:assetId", controller.readFile);
router.delete("/:assetId", controller.deleteFile);

module.exports = router;
