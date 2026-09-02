const { createHmac } = require("node:crypto");
const env = require("../config/env");
const AuditLog = require("../models/audit-log.model");

/**
 * Central audit trail writer.
 *
 * Previously login auditing wrote straight to `mongoose.connection.collection
 * ("auditLogs")`, bypassing all schema validation. Everything now goes through
 * the AuditLog model so the Admin activity screens read validated rows.
 *
 * PRIVACY: raw IPs are never stored. `metadata` is allow-listed by the caller
 * and must never contain reflection text, completion notes, tokens or
 * passwords.
 */

const SENSITIVE_METADATA_KEYS = new Set([
  "password",
  "passwordHash",
  "token",
  "accessToken",
  "refreshToken",
  "otp",
  "otpHash",
  "reflection",
  "reflectionText",
  "note",
  "completionNote",
]);

function hashIp(ip) {
  return createHmac("sha256", env.jwtAccessSecret)
    .update(ip || "unknown")
    .digest("hex");
}

function scrubMetadata(metadata) {
  if (!metadata || typeof metadata !== "object") return undefined;

  const safe = {};
  for (const [key, value] of Object.entries(metadata)) {
    if (SENSITIVE_METADATA_KEYS.has(key)) continue;
    if (value === undefined) continue;
    safe[key] = typeof value === "object" && value !== null ? "[object]" : value;
  }
  return Object.keys(safe).length ? safe : undefined;
}

/**
 * Records an audit entry. Never throws: an audit write failure must not turn a
 * successful user action into a 500, but it is logged so it is not silent.
 */
async function record({
  actorUserId,
  actorRole,
  action,
  targetType,
  targetId,
  result,
  requestId,
  ip,
  metadata,
}) {
  try {
    await AuditLog.create({
      actorUserId,
      actorRole: actorRole || "system",
      action,
      targetType,
      targetId,
      result,
      requestId,
      ipHash: hashIp(ip),
      metadata: scrubMetadata(metadata),
      occurredAt: new Date(),
    });
  } catch (error) {
    console.error(
      `Audit write failed for action=${action} requestId=${requestId}: ${error.message}`
    );
  }
}

module.exports = { record, hashIp };
