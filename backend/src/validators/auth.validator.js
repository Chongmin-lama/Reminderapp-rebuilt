const ApiError = require("../utils/api-error");
const { normalizeE164Phone } = require("../utils/normalization");
const {
  addError,
  throwIfErrors,
  requirePlainBody,
  rejectUnknownKeys,
  normalizeEmail,
  validatePassword,
} = require("./user.validator");

function validateUnifiedLogin(body) {
  const errors = {};
  requirePlainBody(body);
  rejectUnknownKeys(
    body,
    new Set(["identifier", "password", "rememberMe"]),
    errors,
  );

  const rawIdentifier =
    typeof body.identifier === "string" ? body.identifier.trim() : "";
  let identifier;
  let identifierType;

  if (/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(rawIdentifier)) {
    identifier = rawIdentifier.toLowerCase();
    identifierType = "email";
  } else {
    const compactPhone = rawIdentifier.replace(/[\s().-]/g, "");
    const phone =
      normalizeE164Phone(rawIdentifier) ||
      (/^9\d{9}$/.test(compactPhone) ? `+977${compactPhone}` : null);
    if (phone) {
      identifier = phone;
      identifierType = "phone";
    } else if (/^[a-z0-9][a-z0-9._-]{2,29}$/i.test(rawIdentifier)) {
      identifier = rawIdentifier.toLowerCase();
      identifierType = "username";
    } else {
      addError(
        errors,
        "identifier",
        "Enter your email, phone number, or username.",
      );
    }
  }

  if (typeof body.password !== "string" || body.password.length === 0) {
    addError(errors, "password", "Enter your password.");
  } else if (Buffer.byteLength(body.password, "utf8") > 72) {
    addError(errors, "password", "Password must not exceed 72 UTF-8 bytes.");
  }

  if (body.rememberMe !== undefined && typeof body.rememberMe !== "boolean") {
    addError(errors, "rememberMe", "Remember me must be true or false.");
  }

  throwIfErrors(errors);
  return {
    identifier,
    identifierType,
    password: body.password,
    rememberMe: body.rememberMe !== false,
  };
}

function validatePrimaryLogin(body) {
  const fieldErrors = {};

  if (
    body === null ||
    typeof body !== "object" ||
    Array.isArray(body) ||
    Object.getPrototypeOf(body) !== Object.prototype
  ) {
    throw new ApiError(
      400,
      "VALIDATION_ERROR",
      "The request body must be a JSON object.",
      { body: "Send a JSON object." },
    );
  }

  for (const field of Object.keys(body)) {
    if (!["phone", "password"].includes(field)) {
      fieldErrors[field] = "This field is not allowed.";
    }
  }

  const phone = normalizeE164Phone(body.phone);
  if (!phone) {
    fieldErrors.phone = "Use E.164 format, for example +9779812345678.";
  }

  const password = body.password;
  if (typeof password !== "string" || password.length === 0) {
    fieldErrors.password = "Password is required.";
  } else if (Buffer.byteLength(password, "utf8") > 72) {
    fieldErrors.password = "Password must not exceed 72 UTF-8 bytes.";
  }

  if (Object.keys(fieldErrors).length > 0) {
    throw new ApiError(
      400,
      "VALIDATION_ERROR",
      "Some fields are invalid.",
      fieldErrors,
    );
  }

  return { phone, password };
}

function validateSecondaryLogin(body) {
  const fieldErrors = {};

  if (
    body === null ||
    typeof body !== "object" ||
    Array.isArray(body) ||
    Object.getPrototypeOf(body) !== Object.prototype
  ) {
    throw new ApiError(
      400,
      "VALIDATION_ERROR",
      "The request body must be a JSON object.",
      { body: "Send a JSON object." },
    );
  }

  for (const field of Object.keys(body)) {
    if (!["username", "password"].includes(field)) {
      fieldErrors[field] = "This field is not allowed.";
    }
  }

  const username =
    typeof body.username === "string" ? body.username.trim().toLowerCase() : "";
  if (!/^[a-z0-9][a-z0-9._-]{2,29}$/.test(username)) {
    fieldErrors.username =
      "Use 3 to 30 lowercase letters, numbers, dots, underscores, or hyphens.";
  }

  const password = body.password;
  if (typeof password !== "string" || password.length === 0) {
    fieldErrors.password = "Password is required.";
  } else if (Buffer.byteLength(password, "utf8") > 72) {
    fieldErrors.password = "Password must not exceed 72 UTF-8 bytes.";
  }

  if (Object.keys(fieldErrors).length > 0) {
    throw new ApiError(
      400,
      "VALIDATION_ERROR",
      "Some fields are invalid.",
      fieldErrors,
    );
  }

  return { username, password };
}

function validateAdminLogin(body) {
  const errors = {};
  requirePlainBody(body);
  rejectUnknownKeys(body, new Set(["email", "password"]), errors);

  const email = normalizeEmail(body.email, errors, { required: true });

  if (typeof body.password !== "string" || !body.password) {
    addError(errors, "password", "Enter your password.");
  }

  throwIfErrors(errors);
  return { email, password: body.password };
}

function validateChangePassword(body) {
  const errors = {};
  requirePlainBody(body);
  rejectUnknownKeys(body, new Set(["currentPassword", "newPassword"]), errors);

  if (typeof body.currentPassword !== "string" || !body.currentPassword) {
    addError(errors, "currentPassword", "Enter your current password.");
  }

  const newPassword = validatePassword(body.newPassword, errors, "newPassword");

  if (
    typeof body.currentPassword === "string" &&
    body.currentPassword === body.newPassword
  ) {
    addError(
      errors,
      "newPassword",
      "Choose a password you have not used before.",
    );
  }

  throwIfErrors(errors);
  return { currentPassword: body.currentPassword, newPassword };
}

function validatePrimaryEmailVerification(body) {
  const errors = {};
  requirePlainBody(body);
  rejectUnknownKeys(body, new Set(["email", "otp"]), errors);

  const email = normalizeEmail(body.email, errors, { required: true });
  if (typeof body.otp !== "string" || !/^\d{6}$/.test(body.otp.trim())) {
    addError(errors, "otp", "Enter the six-digit code from your email.");
  }

  throwIfErrors(errors);
  return { email, otp: body.otp.trim() };
}

module.exports = {
  validateUnifiedLogin,
  validatePrimaryLogin,
  validateSecondaryLogin,
  validateAdminLogin,
  validateChangePassword,
  validatePrimaryEmailVerification,
};
