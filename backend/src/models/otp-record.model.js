const mongoose = require("mongoose");

/**
 * Hashed one-time codes for phone verification and password reset.
 * `otpHash` is select:false so it can never leak through a generic find().
 */
const otpRecordSchema = new mongoose.Schema(
  {
    userId: { type: mongoose.Schema.Types.ObjectId, ref: "User" },
    purpose: {
      type: String,
      enum: ["primary_phone_verification", "password_reset", "admin_two_factor"],
      required: true,
    },
    targetNormalized: { type: String, required: true },
    otpHash: { type: String, required: true, select: false },
    attemptCount: { type: Number, default: 0 },
    maxAttempts: { type: Number, default: 5 },

    requestedAt: { type: Date, default: Date.now },
    expiresAt: { type: Date, required: true },
    verifiedAt: { type: Date },
    consumedAt: { type: Date },
  },
  { timestamps: true, strict: "throw", optimisticConcurrency: true }
);

otpRecordSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });
otpRecordSchema.index({ userId: 1, purpose: 1, requestedAt: -1 });

module.exports =
  mongoose.models.OtpRecord ||
  mongoose.model("OtpRecord", otpRecordSchema, "otpRecords");
module.exports.otpRecordSchema = otpRecordSchema;
