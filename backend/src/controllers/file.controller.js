const mediaService = require("../services/media.service");
const voiceReminderService = require("../services/voice-reminder.service");
const ApiError = require("../utils/api-error");
const { validateObjectId } = require("../validators/task.validator");

function requestContext(req) {
  return { requestId: req.id, ip: req.ip };
}

/**
 * Accepts either a `data:<mime>;base64,....` data URI or a raw base64 string in
 * `req.body.data`. Returns the decoded bytes and the MIME type (± declared
 * fallback). The magic-byte check in media.service is the real authority on the
 * content type; the sniffed MIME header is only a hint for it.
 */
function decodeBase64File(body) {
  const raw = typeof body?.data === "string" ? body.data.trim() : "";
  if (!raw) return { buffer: null, declaredMimeType: undefined };

  const dataUriMatch = raw.match(/^data:([^;,]+);base64,/);
  const base64 = dataUriMatch ? raw.slice(dataUriMatch[0].length) : raw;
  const declaredMimeType = dataUriMatch ? dataUriMatch[1] : body?.mimeType;
  return { buffer: Buffer.from(base64, "base64"), declaredMimeType };
}

async function uploadFile(req, res) {
  let fileBytes;
  if (req.file) {
    fileBytes = { buffer: req.file.buffer, declaredMimeType: req.file.mimetype };
  } else {
    const decoded = decodeBase64File(req.body);
    if (!decoded.buffer?.length) {
      throw new ApiError(400, "INVALID_UPLOAD", "Attach a file to upload.", {
        file: "Attach a file.",
      });
    }
    fileBytes = decoded;
  }

  const errors = {};
  const relationshipId = validateObjectId(req.body?.relationshipId, "relationshipId", errors, {
    required: false,
  });

  if (Object.keys(errors).length) {
    throw new ApiError(400, "VALIDATION_ERROR", "Some fields are invalid.", errors);
  }

  const durationSeconds =
    req.body?.durationSeconds === undefined ? undefined : Number(req.body.durationSeconds);

  if (durationSeconds !== undefined && !Number.isFinite(durationSeconds)) {
    throw new ApiError(400, "VALIDATION_ERROR", "Some fields are invalid.", {
      durationSeconds: "Send the recording length in seconds.",
    });
  }

  const result = await mediaService.uploadFile(
    {
      buffer: fileBytes.buffer,
      declaredMimeType: fileBytes.declaredMimeType,
      purpose: req.body?.purpose,
      relationshipId,
      durationSeconds,
    },
    req.auth,
    requestContext(req)
  );

  res.status(201).json({ data: result });
}

async function readFile(req, res) {
  const file = await mediaService.readFile(req.params.assetId, req.auth);

  res.set("content-type", file.mimeType);
  res.set("content-length", String(file.sizeBytes));
  // User content is never cached by a shared proxy and is not embeddable.
  res.set("cache-control", "private, no-store");
  res.set("content-disposition", "inline");
  res.set("x-content-type-options", "nosniff");
  res.send(file.buffer);
}

async function deleteFile(req, res) {
  const result = await mediaService.deleteFile(req.params.assetId, req.auth, requestContext(req));
  res.json({ data: result });
}

/* ----------------------------- voice reminders ---------------------------- */

async function attachVoiceReminder(req, res) {
  const errors = {};
  const assetId = validateObjectId(req.body?.assetId, "assetId", errors);
  if (Object.keys(errors).length) {
    throw new ApiError(400, "VALIDATION_ERROR", "Some fields are invalid.", errors);
  }

  const result = await voiceReminderService.attachToTask(
    req.params.taskId,
    assetId,
    req.auth,
    requestContext(req)
  );

  res.status(201).json({ data: result });
}

async function getVoiceReminder(req, res) {
  const result = await voiceReminderService.getForTask(req.params.taskId, req.auth);
  res.json({ data: result });
}

async function deleteVoiceReminder(req, res) {
  const result = await voiceReminderService.detachFromTask(
    req.params.taskId,
    req.auth,
    requestContext(req)
  );
  res.json({ data: result });
}

module.exports = {
  uploadFile,
  readFile,
  deleteFile,
  attachVoiceReminder,
  getVoiceReminder,
  deleteVoiceReminder,
};
