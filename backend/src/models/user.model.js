const mongoose = require("mongoose");

const profileSchema = new mongoose.Schema(
  {
    fullName: {
      type: String,
      required: true,
      trim: true,
      minlength: 2,
      maxlength: 100,
    },
    phoneE164: {
      type: String,
      trim: true,
      match: /^\+[1-9]\d{6,14}$/,
    },
    emailNormalized: {
      type: String,
      lowercase: true,
      trim: true,
      maxlength: 254,
      match: /^[^\s@]+@[^\s@]+\.[^\s@]+$/,
    },
    usernameNormalized: {
      type: String,
      lowercase: true,
      trim: true,
      match: /^[a-z0-9][a-z0-9._-]{2,29}$/,
    },
    dateOfBirth: {
      type: Date,
      validate: {
        validator: (value) => !value || value <= new Date(),
        message: "Date of birth cannot be in the future.",
      },
    },
    timezone: {
      type: String,
      required: true,
      validate: {
        validator(value) {
          try {
            new Intl.DateTimeFormat("en-US", { timeZone: value }).format();
            return true;
          } catch {
            return false;
          }
        },
        message: "Timezone must be a valid IANA timezone.",
      },
    },
    avatarAssetId: { type: mongoose.Schema.Types.ObjectId, ref: "MediaAsset" },
  },
  { _id: false, strict: "throw" }
);

const authSchema = new mongoose.Schema(
  {
    passwordHash: { type: String, required: true, select: false },
    mustChangePassword: { type: Boolean, default: false },
    temporaryPasswordIssuedAt: { type: Date },
    credentialVersion: { type: Number, default: 0 },
    passwordChangedAt: { type: Date },
    failedLoginAttempts: { type: Number, default: 0 },
    lockedUntil: { type: Date },
    lastLoginAt: { type: Date },
  },
  { _id: false, strict: "throw" }
);

const notificationPreferencesSchema = new mongoose.Schema(
  {
    missedImportantTasks: { type: Boolean, default: true },
    incompleteTasks: { type: Boolean, default: true },
    missedCheckIns: { type: Boolean, default: true },
    patternAlerts: { type: Boolean, default: true },
    channel: {
      type: String,
      enum: ["push", "email", "both"],
      default: "push",
    },
    quietHours: {
      enabled: { type: Boolean, default: false },
      startMinute: { type: Number, min: 0, max: 1439 },
      endMinute: { type: Number, min: 0, max: 1439 },
    },
    dailySummary: {
      enabled: { type: Boolean, default: false },
      timeMinute: { type: Number, min: 0, max: 1439 },
    },
    newLoginAlerts: { type: Boolean, default: true },
    hidePrivateNotificationPreviews: { type: Boolean, default: true },
  },
  { _id: false, strict: "throw" }
);

const userSchema = new mongoose.Schema(
  {
    role: {
      type: String,
      enum: ["admin", "primary", "secondary"],
      required: true,
      immutable: true,
    },
    status: {
      type: String,
      enum: [
        "active",
        "login_disabled",
        "suspended",
        "deletion_requested",
        "deleted",
      ],
      required: true,
      default: "active",
    },
    profile: { type: profileSchema, required: true },
    auth: { type: authSchema, required: true },
    createdByUserId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      immutable: true,
    },
    notificationPreferences: {
      type: notificationPreferencesSchema,
      default() {
        return this.role === "primary" ? {} : undefined;
      },
    },
    deletionRequestedAt: { type: Date },
    deletedAt: { type: Date },
    purgeAt: { type: Date },
    retentionPolicyVersion: { type: String },
  },
  {
    timestamps: true,
    strict: "throw",
    optimisticConcurrency: true,
  }
);

userSchema.index(
  { "profile.phoneE164": 1 },
  {
    unique: true,
    partialFilterExpression: { "profile.phoneE164": { $type: "string" } },
  }
);
userSchema.index(
  { "profile.emailNormalized": 1 },
  {
    unique: true,
    partialFilterExpression: { "profile.emailNormalized": { $type: "string" } },
  }
);
userSchema.index(
  { "profile.usernameNormalized": 1 },
  {
    unique: true,
    partialFilterExpression: {
      "profile.usernameNormalized": { $type: "string" },
    },
  }
);
userSchema.index({ role: 1, status: 1, createdAt: -1 });
userSchema.index({ createdByUserId: 1, role: 1, status: 1 });

userSchema.pre("validate", function validateRoleLoginIdentifier() {
  const profile = this.profile || {};
  const requiredIdentifiers = {
    primary: [
      ["phoneE164", "Primary users require a phone number."],
      ["emailNormalized", "Primary users require an email address."],
    ],
    secondary: [["usernameNormalized", "Secondary users require a username."]],
    admin: [["emailNormalized", "Admin users require an email address."]],
  }[this.role] || [];

  for (const [field, message] of requiredIdentifiers) {
    if (!profile[field]) {
      this.invalidate(`profile.${field}`, message);
    }
  }

  if (this.role !== "secondary" && profile.dateOfBirth) {
    this.invalidate(
      "profile.dateOfBirth",
      "Date of birth is only stored for Secondary users."
    );
  }
});

const User =
  mongoose.models.User || mongoose.model("User", userSchema, "users");

module.exports = User;
module.exports.userSchema = userSchema;
