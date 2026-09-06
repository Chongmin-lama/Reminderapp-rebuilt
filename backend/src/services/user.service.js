const bcrypt = require("bcryptjs");
const crypto = require("node:crypto");
const mongoose = require("mongoose");
const env = require("../config/env");
const User = require("../models/user.model");
const OtpRecord = require("../models/otp-record.model");
const ApiError = require("../utils/api-error");
const { sendEmail } = require("./transports/email.transport");

function ensureObjectId(value) {
  if (!mongoose.isValidObjectId(value)) {
    throw new ApiError(400, "INVALID_USER_ID", "The User ID is invalid.");
  }
}

function dateOnly(value) {
  return value ? new Date(value).toISOString().slice(0, 10) : undefined;
}

function toSafeUser(user) {
  const value = typeof user.toObject === "function" ? user.toObject() : user;
  const profile = value.profile || {};
  const auth = value.auth || {};

  const safeUser = {
    id: String(value._id),
    role: value.role,
    status: value.status,
    profile: {
      fullName: profile.fullName,
      phoneE164: profile.phoneE164,
      emailNormalized: profile.emailNormalized,
      usernameNormalized: profile.usernameNormalized,
      dateOfBirth: dateOnly(profile.dateOfBirth),
      timezone: profile.timezone,
      avatarAssetId: profile.avatarAssetId
        ? String(profile.avatarAssetId)
        : undefined,
    },
    access: {
      mustChangePassword: Boolean(auth.mustChangePassword),
      passwordChangedAt: auth.passwordChangedAt,
      lastLoginAt: auth.lastLoginAt,
    },
    createdByUserId: value.createdByUserId
      ? String(value.createdByUserId)
      : undefined,
    createdAt: value.createdAt,
    updatedAt: value.updatedAt,
    version: value.__v,
  };

  if (value.role === "primary") {
    safeUser.notificationPreferences = value.notificationPreferences;
  }

  if (value.status === "deletion_requested" || value.status === "deleted") {
    safeUser.deletion = {
      requestedAt: value.deletionRequestedAt,
      deletedAt: value.deletedAt,
      purgeAt: value.purgeAt,
      retentionPolicyVersion: value.retentionPolicyVersion,
    };
  }

  return safeUser;
}

async function createPrimaryUser(input) {
  if (bcrypt.truncates(input.password)) {
    throw new ApiError(400, "VALIDATION_ERROR", "Some fields are invalid.", {
      password: "Password must not exceed 72 UTF-8 bytes.",
    });
  }

  const now = new Date();
  const passwordHash = await bcrypt.hash(input.password, env.bcryptRounds);
  const profile = {
    fullName: input.fullName,
    timezone: input.timezone,
  };

  if (input.phone !== undefined) profile.phoneE164 = input.phone;
  if (input.email !== undefined) profile.emailNormalized = input.email;
  const user = new User({
    role: "primary",
    status: "pending_verification",
    profile,
    auth: {
      passwordHash,
      mustChangePassword: false,
      passwordChangedAt: now,
    },
    notificationPreferences: input.notificationPreferences,
  });

  await user.save();

  const otp = crypto.randomInt(100000, 1000000).toString();
  await OtpRecord.create({
    userId: user._id,
    purpose: "primary_email_verification",
    targetNormalized: input.email,
    otpHash: await bcrypt.hash(otp, env.bcryptRounds),
    expiresAt: new Date(Date.now() + env.otpExpiryMinutes * 60 * 1000),
  });

  try {
    await sendEmail({
      to: input.email,
      subject: "Verify your Careminder account",
      text: `Your Careminder verification code is ${otp}. It expires in ${env.otpExpiryMinutes} minutes.`,
    });
  } catch {
    await User.deleteOne({ _id: user._id, status: "pending_verification" });
    await OtpRecord.deleteMany({ userId: user._id });
    throw new ApiError(
      503,
      "EMAIL_DELIVERY_UNAVAILABLE",
      "We could not send the verification email. Please try again later.",
    );
  }

  return toSafeUser(user);
}

async function verifyPrimaryEmail({ email, otp }) {
  const user = await User.findOne({
    role: "primary",
    status: "pending_verification",
    "profile.emailNormalized": email,
  });
  if (!user) {
    throw new ApiError(
      400,
      "VERIFICATION_FAILED",
      "The code is invalid or expired.",
    );
  }

  const record = await OtpRecord.findOne({
    userId: user._id,
    purpose: "primary_email_verification",
    targetNormalized: email,
    consumedAt: { $exists: false },
    expiresAt: { $gt: new Date() },
  }).select("+otpHash");

  if (!record || record.attemptCount >= record.maxAttempts) {
    throw new ApiError(
      400,
      "VERIFICATION_FAILED",
      "The code is invalid or expired.",
    );
  }

  if (!(await bcrypt.compare(otp, record.otpHash))) {
    record.attemptCount += 1;
    await record.save();
    throw new ApiError(
      400,
      "VERIFICATION_FAILED",
      "The code is invalid or expired.",
    );
  }

  record.verifiedAt = new Date();
  record.consumedAt = new Date();
  await record.save();
  user.status = "active";
  await user.save();
  return toSafeUser(user);
}

function escapeRegularExpression(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

async function listUsers(options) {
  const filter = {};

  if (options.role) filter.role = options.role;
  if (options.status === "deleted" && !options.includeDeleted) {
    throw new ApiError(
      400,
      "INCLUDE_DELETED_REQUIRED",
      "Set includeDeleted=true to request deleted users.",
    );
  }
  if (options.status) {
    filter.status = options.status;
  } else if (!options.includeDeleted) {
    filter.status = { $ne: "deleted" };
  }

  if (options.q) {
    const search = new RegExp(escapeRegularExpression(options.q), "i");
    filter.$or = [
      { "profile.fullName": search },
      { "profile.phoneE164": search },
      { "profile.emailNormalized": search },
      { "profile.usernameNormalized": search },
    ];
  }

  const sortField =
    options.sortBy === "fullName" ? "profile.fullName" : options.sortBy;
  const sortDirection = options.sortOrder === "asc" ? 1 : -1;
  const sort = { [sortField]: sortDirection, _id: sortDirection };
  const skip = (options.page - 1) * options.limit;

  const [users, total] = await Promise.all([
    User.find(filter).sort(sort).skip(skip).limit(options.limit).lean(),
    User.countDocuments(filter),
  ]);

  return {
    users: users.map(toSafeUser),
    pagination: {
      page: options.page,
      limit: options.limit,
      total,
      totalPages: total === 0 ? 0 : Math.ceil(total / options.limit),
    },
  };
}

async function getUserById(userId, { includeDeleted = false } = {}) {
  ensureObjectId(userId);

  const filter = { _id: userId };
  if (!includeDeleted) filter.status = { $ne: "deleted" };

  const user = await User.findOne(filter).lean();
  if (!user) {
    throw new ApiError(404, "USER_NOT_FOUND", "User was not found.");
  }

  return toSafeUser(user);
}

function roleAllowedUpdateFields(role) {
  return {
    primary: new Set([
      "fullName",
      "phone",
      "email",
      "timezone",
      "notificationPreferences",
    ]),
    secondary: new Set([
      "fullName",
      "phone",
      "username",
      "timezone",
      "dateOfBirth",
    ]),
    admin: new Set(["fullName", "email", "timezone"]),
  }[role];
}

function applyNestedPatch(user, prefix, patch) {
  for (const [key, value] of Object.entries(patch)) {
    if (
      value !== null &&
      typeof value === "object" &&
      !Array.isArray(value) &&
      !(value instanceof Date)
    ) {
      applyNestedPatch(user, `${prefix}.${key}`, value);
    } else {
      user.set(`${prefix}.${key}`, value);
    }
  }
}

async function updateUser(userId, input) {
  ensureObjectId(userId);

  const user = await User.findById(userId);
  if (
    !user ||
    user.status === "deletion_requested" ||
    user.status === "deleted"
  ) {
    throw new ApiError(404, "USER_NOT_FOUND", "User was not found.");
  }

  if (input.version !== undefined && input.version !== user.__v) {
    throw new ApiError(
      409,
      "VERSION_CONFLICT",
      "This user changed since it was last loaded. Refresh and try again.",
    );
  }

  const allowedFields = roleAllowedUpdateFields(user.role);
  const requestedFields = Object.keys(input).filter(
    (field) => field !== "version",
  );
  const disallowedFields = requestedFields.filter(
    (field) => !allowedFields.has(field),
  );

  if (disallowedFields.length > 0) {
    throw new ApiError(
      400,
      "ROLE_FIELD_NOT_ALLOWED",
      "One or more fields are not allowed for this user role.",
      Object.fromEntries(
        disallowedFields.map((field) => [
          field,
          `This field cannot be changed for a ${user.role} user.`,
        ]),
      ),
    );
  }

  if (
    user.role === "primary" &&
    input.phone === undefined &&
    requestedFields.includes("phone")
  ) {
    throw new ApiError(400, "VALIDATION_ERROR", "Some fields are invalid.", {
      phone: "Primary users require a phone number.",
    });
  }
  if (
    user.role === "primary" &&
    input.email === undefined &&
    requestedFields.includes("email")
  ) {
    throw new ApiError(400, "VALIDATION_ERROR", "Some fields are invalid.", {
      email: "Primary users require an email address.",
    });
  }
  if (
    user.role === "secondary" &&
    input.username === undefined &&
    requestedFields.includes("username")
  ) {
    throw new ApiError(400, "VALIDATION_ERROR", "Some fields are invalid.", {
      username: "Secondary users require a username.",
    });
  }
  if (
    user.role === "admin" &&
    input.email === undefined &&
    requestedFields.includes("email")
  ) {
    throw new ApiError(400, "VALIDATION_ERROR", "Some fields are invalid.", {
      email: "Admin users require an email address.",
    });
  }

  const profilePathByField = {
    fullName: "fullName",
    phone: "phoneE164",
    email: "emailNormalized",
    username: "usernameNormalized",
    timezone: "timezone",
    dateOfBirth: "dateOfBirth",
  };

  for (const [field, profilePath] of Object.entries(profilePathByField)) {
    if (requestedFields.includes(field)) {
      user.set(`profile.${profilePath}`, input[field]);
    }
  }

  if (requestedFields.includes("notificationPreferences")) {
    applyNestedPatch(
      user,
      "notificationPreferences",
      input.notificationPreferences,
    );
  }

  await user.save();
  return toSafeUser(user);
}

async function readDeletionPolicy() {
  const settings = await mongoose.connection
    .collection("systemSettings")
    .findOne(
      { key: "global" },
      { projection: { deletedAccountRetentionDays: 1, version: 1 } },
    );

  const configuredDays = settings?.deletedAccountRetentionDays;
  const validConfiguredDays =
    Number.isInteger(configuredDays) &&
    configuredDays >= 1 &&
    configuredDays <= 3650;

  return {
    days: validConfiguredDays
      ? configuredDays
      : env.deletedAccountRetentionDays,
    version: String(settings?.version || 1),
  };
}

async function revokeUserDomainAccess(user, now) {
  const relationships = mongoose.connection.collection("careRelationships");
  const relationshipFilter = {
    $or: [{ primaryUserId: user._id }, { secondaryUserId: user._id }],
  };
  const relationshipRows = await relationships
    .find(relationshipFilter, { projection: { _id: 1 } })
    .toArray();
  const relationshipIds = relationshipRows.map((row) => row._id);
  const relationshipScopedFilter = { $in: relationshipIds };

  const cleanupOperations = [
    mongoose.connection.collection("authSessions").updateMany(
      { userId: user._id, revokedAt: { $exists: false } },
      {
        $set: {
          revokedAt: now,
          revokeReason: "security",
          updatedAt: now,
        },
      },
    ),
    mongoose.connection.collection("devices").updateMany(
      { userId: user._id, status: "active" },
      {
        $set: {
          status: "revoked",
          revokedAt: now,
          updatedAt: now,
        },
      },
    ),
    relationships.updateMany(
      { ...relationshipFilter, status: { $ne: "revoked" } },
      {
        $set: {
          status: "revoked",
          revokedAt: now,
          "consent.revokedAt": now,
          updatedAt: now,
        },
      },
    ),
    mongoose.connection.collection("tasks").updateMany(
      {
        relationshipId: relationshipScopedFilter,
        state: { $in: ["active", "paused"] },
      },
      {
        $set: {
          state: "archived",
          archivedAt: now,
          updatedAt: now,
        },
      },
    ),
    mongoose.connection.collection("taskOccurrences").updateMany(
      {
        relationshipId: relationshipScopedFilter,
        state: "scheduled",
      },
      { $set: { state: "cancelled", updatedAt: now } },
    ),
    mongoose.connection.collection("checkInSchedules").updateMany(
      {
        $or: [
          { secondaryUserId: user._id },
          { managedByRelationshipId: relationshipScopedFilter },
        ],
        enabled: true,
      },
      {
        $set: {
          enabled: false,
          disabledAt: now,
          updatedAt: now,
        },
      },
    ),
  ];

  if (user.role === "secondary") {
    cleanupOperations.push(
      mongoose.connection
        .collection("checkIns")
        .updateMany(
          { secondaryUserId: user._id, state: "scheduled" },
          { $set: { state: "cancelled", updatedAt: now } },
        ),
    );
  }

  await Promise.all(cleanupOperations);
}

async function deleteUser(userId) {
  ensureObjectId(userId);

  const user = await User.findById(userId);
  if (!user) {
    throw new ApiError(404, "USER_NOT_FOUND", "User was not found.");
  }

  const now = new Date();
  if (!user.deletionRequestedAt || !user.purgeAt) {
    const policy = await readDeletionPolicy();
    user.deletionRequestedAt ||= now;
    user.purgeAt ||= new Date(
      user.deletionRequestedAt.getTime() + policy.days * 24 * 60 * 60 * 1000,
    );
    user.retentionPolicyVersion ||= policy.version;
  }

  if (!["deletion_requested", "deleted"].includes(user.status)) {
    user.status = "deletion_requested";
    user.auth.credentialVersion += 1;
    await user.save();
  }

  // Every retry runs the cleanup, including retries for an already-deleted
  // user. This keeps standalone MongoDB deletion recoverable without a
  // multi-document transaction.
  await revokeUserDomainAccess(user, now);

  if (user.status !== "deleted") {
    user.status = "deleted";
    user.deletedAt = now;
    await user.save();
  }

  return toSafeUser(user);
}

module.exports = {
  createPrimaryUser,
  verifyPrimaryEmail,
  listUsers,
  getUserById,
  updateUser,
  deleteUser,
  toSafeUser,
};
