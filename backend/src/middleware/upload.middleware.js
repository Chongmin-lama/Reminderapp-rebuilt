const multer = require("multer");
const env = require("../config/env");
const ApiError = require("../utils/api-error");

/**
 * Multipart upload handling.
 *
 * Memory storage is used deliberately: the bytes are validated by magic-byte
 * sniffing BEFORE anything is written, so an unsupported or malicious file
 * never touches the filesystem. The size cap here is a hard stop at the network
 * layer, in addition to the per-purpose limit checked in media.service.
 */

const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: Math.max(env.maxImageBytes, env.maxAudioBytes),
    files: 1,
    fields: 5,
  },
});

function singleFile(fieldName = "file") {
  const handler = upload.single(fieldName);

  return function uploadHandler(req, res, next) {
    handler(req, res, (error) => {
      if (!error) return next();

      if (error instanceof multer.MulterError) {
        const message =
          error.code === "LIMIT_FILE_SIZE"
            ? "That file is too large."
            : error.code === "LIMIT_FILE_COUNT"
              ? "Upload one file at a time."
              : "The upload could not be read.";

        return next(
          new ApiError(
            error.code === "LIMIT_FILE_SIZE" ? 413 : 400,
            "INVALID_UPLOAD",
            message,
            { file: message }
          )
        );
      }

      return next(error);
    });
  };
}

module.exports = { singleFile };
