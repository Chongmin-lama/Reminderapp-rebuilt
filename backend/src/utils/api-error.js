class ApiError extends Error {
  constructor(status, code, message, fieldErrors, options = {}) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.code = code;
    this.fieldErrors = fieldErrors;
    this.retryAfterSeconds = options.retryAfterSeconds;
  }
}

module.exports = ApiError;
