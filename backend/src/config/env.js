const path = require("node:path");
const dotenv = require("dotenv");

dotenv.config({
  path: path.resolve(__dirname, "../../.env"),
  quiet: true,
});

function readInteger(name, fallback, { min, max }) {
  const rawValue = process.env[name];
  const value = rawValue === undefined ? fallback : Number(rawValue);

  if (!Number.isInteger(value) || value < min || value > max) {
    throw new Error(`${name} must be an integer between ${min} and ${max}.`);
  }

  return value;
}

function readBoolean(name, fallback) {
  const rawValue = process.env[name];
  if (rawValue === undefined) return fallback;
  if (rawValue === "true") return true;
  if (rawValue === "false") return false;
  throw new Error(`${name} must be true or false.`);
}

function readRequiredString(name, { minLength = 1 } = {}) {
  const value = process.env[name];
  if (typeof value !== "string" || value.length < minLength) {
    throw new Error(`${name} must contain at least ${minLength} characters.`);
  }
  return value;
}

function isValidTimeZone(value) {
  try {
    new Intl.DateTimeFormat("en-US", { timeZone: value }).format();
    return true;
  } catch {
    return false;
  }
}

const nodeEnv = process.env.NODE_ENV || "development";
if (!["development", "test", "production"].includes(nodeEnv)) {
  throw new Error("NODE_ENV must be development, test, or production.");
}

const enableLocalUserCrud = readBoolean("ENABLE_LOCAL_USER_CRUD", false);
if (enableLocalUserCrud && !["development", "test"].includes(nodeEnv)) {
  throw new Error(
    "ENABLE_LOCAL_USER_CRUD may only be enabled in development or test.",
  );
}
const mongoUri =
  process.env.MONGODB_URI ||
  (nodeEnv === "production"
    ? undefined
    : "mongodb://127.0.0.1:27017/checkin_platform");

if (!mongoUri) {
  throw new Error("MONGODB_URI is required when NODE_ENV=production.");
}

const defaultTimezone = process.env.DEFAULT_TIMEZONE || "Asia/Kathmandu";

if (!isValidTimeZone(defaultTimezone)) {
  throw new Error("DEFAULT_TIMEZONE must be a valid IANA timezone.");
}

module.exports = Object.freeze({
  nodeEnv,
  isProduction: nodeEnv === "production",
  enableLocalUserCrud,
  port: readInteger("PORT", 5000, { min: 1, max: 65535 }),
  host: process.env.HOST || "127.0.0.1",
  mongoUri,
  defaultTimezone,
  bcryptRounds: readInteger("BCRYPT_ROUNDS", 12, { min: 8, max: 14 }),
  deletedAccountRetentionDays: readInteger(
    "DELETED_ACCOUNT_RETENTION_DAYS",
    30,
    { min: 1, max: 3650 },
  ),
  jwtAccessSecret: readRequiredString("JWT_ACCESS_SECRET", { minLength: 32 }),
  jwtAccessTtlSeconds: readInteger("JWT_ACCESS_TTL_SECONDS", 900, {
    min: 60,
    max: 3600,
  }),
  jwtRememberedTtlSeconds: readInteger(
    "JWT_REMEMBERED_TTL_SECONDS",
    30 * 24 * 60 * 60,
    { min: 3600, max: 365 * 24 * 60 * 60 },
  ),
  jwtIssuer: process.env.JWT_ISSUER || "carecheck-api",
  jwtAudience: process.env.JWT_AUDIENCE || "carecheck-mobile",
  loginWindowMinutes: readInteger("LOGIN_WINDOW_MINUTES", 15, {
    min: 1,
    max: 1440,
  }),
  loginIpLimit: readInteger("LOGIN_IP_LIMIT", 20, { min: 1, max: 10000 }),
  loginAccountLimit: readInteger("LOGIN_ACCOUNT_LIMIT", 5, {
    min: 1,
    max: 1000,
  }),
  loginMaxFailures: readInteger("LOGIN_MAX_FAILURES", 10, {
    min: 1,
    max: 100,
  }),
  loginLockMinutes: readInteger("LOGIN_LOCK_MINUTES", 15, {
    min: 1,
    max: 1440,
  }),
  // Comma-separated list of browser origins permitted to call the API. The
  // Expo web dev server (http://localhost:8081/8082) is allowed automatically
  // outside production; anything else must be listed explicitly.
  allowedOrigins: (() => {
    const configured = (process.env.ALLOWED_ORIGINS || "")
      .split(",")
      .map((origin) => origin.trim())
      .filter(Boolean);
    if (process.env.NODE_ENV === "production") return configured;
    return [
      "http://localhost:8081",
      "http://127.0.0.1:8081",
      "http://localhost:8082",
      "http://127.0.0.1:8082",
      ...configured,
    ];
  })(),
  // --- file storage ---
  // "local" writes to backend/uploads during development; "s3" is the AWS
  // target and is selected by configuration alone.
  storageDriver: (() => {
    const value = process.env.STORAGE_DRIVER || "local";
    if (!["local", "s3"].includes(value)) {
      throw new Error("STORAGE_DRIVER must be local or s3.");
    }
    return value;
  })(),
  storageLocalPath: process.env.STORAGE_LOCAL_PATH || "./uploads",
  maxImageBytes: readInteger("MAX_IMAGE_BYTES", 5 * 1024 * 1024, {
    min: 1024,
    max: 20 * 1024 * 1024,
  }),
  maxVoiceSeconds: readInteger("MAX_VOICE_SECONDS", 30, { min: 1, max: 300 }),
  maxAudioBytes: readInteger("MAX_AUDIO_BYTES", 2 * 1024 * 1024, {
    min: 1024,
    max: 20 * 1024 * 1024,
  }),
  registrationIpLimit: readInteger("REGISTRATION_IP_LIMIT", 10, {
    min: 1,
    max: 10000,
  }),
  smtpHost: process.env.SMTP_HOST || "",
  smtpPort: readInteger("SMTP_PORT", 587, { min: 1, max: 65535 }),
  smtpSecure: readBoolean("SMTP_SECURE", false),
  smtpUser: process.env.SMTP_USER || "",
  smtpPassword: process.env.SMTP_PASSWORD || "",
  smtpFrom: process.env.SMTP_FROM || process.env.SMTP_USER || "",
  otpExpiryMinutes: readInteger("OTP_EXPIRY_MINUTES", 10, { min: 1, max: 60 }),
});
