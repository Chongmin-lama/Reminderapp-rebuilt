const { randomUUID } = require("node:crypto");
const ApiError = require("../utils/api-error");

function requestContext(req, res, next) {
  const suppliedRequestId = req.get("x-request-id");
  req.id =
    suppliedRequestId && /^[A-Za-z0-9._-]{1,100}$/.test(suppliedRequestId)
      ? suppliedRequestId
      : randomUUID();
  res.set("x-request-id", req.id);
  next();
}

function notFound(req, res, next) {
  next(new ApiError(404, "ROUTE_NOT_FOUND", "API route was not found."));
}

function duplicateKeyError(error) {
  const databaseField = Object.keys(error.keyPattern || error.keyValue || {})[0];
  const apiField = {
    "profile.phoneE164": "phone",
    "profile.emailNormalized": "email",
    "profile.usernameNormalized": "username",
  }[databaseField] || databaseField || "identifier";

  return new ApiError(
    409,
    "DUPLICATE_USER_IDENTIFIER",
    "A user already has that login or contact identifier.",
    { [apiField]: "This value is already in use." }
  );
}

function mongooseValidationError(error) {
  const fieldErrors = Object.fromEntries(
    Object.entries(error.errors).map(([field, value]) => [
      field,
      value.message,
    ])
  );

  return new ApiError(
    400,
    "VALIDATION_ERROR",
    "Some fields are invalid.",
    fieldErrors
  );
}

function normalizeError(error) {
  if (error instanceof ApiError) return error;
  if (error?.code === 11000) return duplicateKeyError(error);
  if (error?.name === "ValidationError") {
    return mongooseValidationError(error);
  }
  if (error?.name === "CastError") {
    return new ApiError(400, "INVALID_VALUE", "A supplied value is invalid.");
  }
  if (error?.name === "StrictModeError") {
    return new ApiError(400, "UNKNOWN_FIELD", error.message);
  }
  if (error?.name === "VersionError") {
    return new ApiError(
      409,
      "VERSION_CONFLICT",
      "This user was changed by another request. Refresh and try again."
    );
  }
  if (error?.type === "entity.parse.failed") {
    return new ApiError(400, "INVALID_JSON", "The request body is not valid JSON.");
  }
  if (error?.type === "entity.too.large") {
    return new ApiError(
      413,
      "PAYLOAD_TOO_LARGE",
      "The JSON request body must not exceed 100 KB."
    );
  }

  return new ApiError(500, "INTERNAL_ERROR", "An unexpected error occurred.");
}

function errorHandler(error, req, res, next) {
  if (res.headersSent) {
    return next(error);
  }

  const normalized = normalizeError(error);

  if (normalized.retryAfterSeconds) {
    res.set("retry-after", String(normalized.retryAfterSeconds));
  }

  if (normalized.status >= 500 && !(error instanceof ApiError)) {
    console.error({
      requestId: req.id,
      name: error.name,
      message: error.message,
      stack: process.env.NODE_ENV === "production" ? undefined : error.stack,
    });
  }

  const response = {
    error: {
      code: normalized.code,
      message: normalized.message,
      requestId: req.id,
    },
  };

  if (normalized.fieldErrors) {
    response.error.fieldErrors = normalized.fieldErrors;
  }

  return res.status(normalized.status).json(response);
}

module.exports = {
  requestContext,
  notFound,
  errorHandler,
};
