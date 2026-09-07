const { createHash } = require("node:crypto");
const { rateLimit, ipKeyGenerator } = require("express-rate-limit");
const env = require("../config/env");
const ApiError = require("../utils/api-error");
const { normalizeE164Phone } = require("../utils/normalization");

function handler(code, message) {
  return (req, res, next, options) => {
    next(
      new ApiError(429, code, message, undefined, {
        retryAfterSeconds: Math.ceil(options.windowMs / 1000),
      })
    );
  };
}

const sharedOptions = {
  windowMs: env.loginWindowMinutes * 60 * 1000,
  standardHeaders: "draft-8",
  legacyHeaders: false,
  skipSuccessfulRequests: true,
};

const primaryLoginIpLimiter = rateLimit({
  ...sharedOptions,
  limit: env.loginIpLimit,

  handler: (req, res) => {
    const resetTime = req.rateLimit?.resetTime;

    const remainingMs = resetTime
      ? Math.max(0, resetTime.getTime() - Date.now())
      : env.loginLockMinutes * 60 * 1000;

    const remainingMinutes = Math.max(
      1,
      Math.ceil(remainingMs / 60000),
    );

    return res.status(429).json({
      code: "LOGIN_RATE_LIMITED",
      message: `Too many login attempts. Please try again in ${remainingMinutes} minute${
        remainingMinutes === 1 ? "" : "s"
      }.`
    });
  },
});


const primaryLoginAccountLimiter = rateLimit({
  ...sharedOptions,
  limit: env.loginAccountLimit,
  keyGenerator(req) {
    const phone = normalizeE164Phone(req.body?.phone) || "invalid-phone";
    const phoneHash = createHash("sha256").update(phone).digest("hex");
    return `${ipKeyGenerator(req.ip)}:${phoneHash}`;
  },
  handler: handler(
    "LOGIN_RATE_LIMITED",
    "Too many login attempts. Wait before trying again."
  ),
});

const primaryRegistrationLimiter = rateLimit({
  windowMs: 60 * 60 * 1000,
  limit: env.registrationIpLimit,
  standardHeaders: "draft-8",
  legacyHeaders: false,
  skipSuccessfulRequests: false,
  handler: handler(
    "REGISTRATION_RATE_LIMITED",
    "Too many account creation attempts. Wait before trying again."
  ),
});

module.exports = {
  primaryLoginIpLimiter,
  primaryLoginAccountLimiter,
  primaryRegistrationLimiter,
};
