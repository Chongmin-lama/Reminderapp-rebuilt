const mongoose = require("mongoose");

/**
 * Refresh-token session, one row per device login. The TTL index on
 * `expiresAt` lets MongoDB expire dead sessions without a cron job.
 */
const authSessionSchema = new mongoose.Schema(
  {
    userId: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true },
    deviceId: { type: mongoose.Schema.Types.ObjectId, ref: "Device", required: true },

    refreshTokenHash: { type: String, required: true },
    tokenFamilyId: { type: String, required: true },
    credentialVersion: { type: Number, required: true },

    issuedAt: { type: Date, default: Date.now },
    lastUsedAt: { type: Date },
    expiresAt: { type: Date, required: true },

    revokedAt: { type: Date },
    revokeReason: {
      type: String,
      enum: ["logout", "device_removed", "password_reset", "security"],
    },
    replacedBySessionId: { type: mongoose.Schema.Types.ObjectId, ref: "AuthSession" },
  },
  { timestamps: true, strict: "throw", optimisticConcurrency: true }
);

authSessionSchema.index({ refreshTokenHash: 1 }, { unique: true });
authSessionSchema.index({ userId: 1, deviceId: 1, revokedAt: 1 });
authSessionSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 }); // TTL

module.exports =
  mongoose.models.AuthSession ||
  mongoose.model("AuthSession", authSessionSchema, "authSessions");
module.exports.authSessionSchema = authSessionSchema;
