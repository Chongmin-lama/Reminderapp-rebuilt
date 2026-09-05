const bcrypt = require("bcryptjs");
const env = require("../config/env");
const User = require("../models/user.model");
const ApiError = require("../utils/api-error");
const { createAccessToken } = require("../utils/access-token");
const { toSafeUser } = require("./user.service");
const auditService = require("./audit.service");

const dummyPasswordHash = bcrypt.hash(
  "carecheck-dummy-password",
  env.bcryptRounds,
);

async function writeLoginAudit({ user, role, requestId, ip, result, reason }) {
  const authenticated = result === "success";
  await auditService.record({
    actorUserId: authenticated ? user?._id : undefined,
    actorRole: authenticated ? role : "system",
    action: `auth.${role}_login`,
    targetType: "user",
    targetId: user?._id,
    result,
    requestId,
    ip,
    metadata: { reason },
  });
}

async function recordFailedLogin(user, role, now) {
  const lastLoginCondition = user.auth.lastLoginAt
    ? { "auth.lastLoginAt": user.auth.lastLoginAt }
    : {
        $or: [
          { "auth.lastLoginAt": { $exists: false } },
          { "auth.lastLoginAt": null },
        ],
      };
  const unlockedCondition = {
    $or: [
      { "auth.lockedUntil": { $exists: false } },
      { "auth.lockedUntil": null },
      { "auth.lockedUntil": { $lte: now } },
    ],
  };
  const expiredLockExpression = {
    $and: [
      { $ne: [{ $ifNull: ["$auth.lockedUntil", null] }, null] },
      { $lte: ["$auth.lockedUntil", now] },
    ],
  };
  const lockUntil = new Date(now.getTime() + env.loginLockMinutes * 60 * 1000);

  await User.updateOne(
    {
      _id: user._id,
      role,
      status: "active",
      "auth.credentialVersion": user.auth.credentialVersion,
      $and: [lastLoginCondition, unlockedCondition],
    },
    [
      {
        $set: {
          "auth.failedLoginAttempts": {
            $add: [
              {
                $cond: [
                  expiredLockExpression,
                  0,
                  { $ifNull: ["$auth.failedLoginAttempts", 0] },
                ],
              },
              1,
            ],
          },
          updatedAt: now,
        },
      },
      {
        $set: {
          "auth.lockedUntil": {
            $cond: [
              {
                $gte: ["$auth.failedLoginAttempts", env.loginMaxFailures],
              },
              lockUntil,
              {
                $cond: [expiredLockExpression, "$$REMOVE", "$auth.lockedUntil"],
              },
            ],
          },
        },
      },
    ],
    { updatePipeline: true, timestamps: false },
  );
}

function invalidCredentialsError(identifierLabel) {
  return new ApiError(
    401,
    "INVALID_CREDENTIALS",
    `The ${identifierLabel} or password is incorrect.`,
  );
}

async function finishLogin({
  user,
  role,
  identifierLabel,
  input,
  context,
  rememberMe = false,
}) {
  const now = new Date();
  const passwordHash = user?.auth?.passwordHash || (await dummyPasswordHash);
  const passwordMatches = await bcrypt.compare(input.password, passwordHash);

  const loginIsLocked = Boolean(
    user?.auth?.lockedUntil && user.auth.lockedUntil > now,
  );

  if (!user || !passwordMatches) {
    if (user && !loginIsLocked) await recordFailedLogin(user, role, now);
    await writeLoginAudit({
      user,
      role,
      ...context,
      result: "denied",
      reason: "invalid_credentials",
    });
    throw invalidCredentialsError(identifierLabel);
  }

  if (loginIsLocked) {
    const retryAfterSeconds = Math.max(
      1,
      Math.ceil((user.auth.lockedUntil.getTime() - now.getTime()) / 1000),
    );
    await writeLoginAudit({
      user,
      role,
      ...context,
      result: "denied",
      reason: "temporarily_locked",
    });
    throw new ApiError(
      429,
      "LOGIN_TEMPORARILY_LOCKED",
      "Login is temporarily locked. Wait before trying again.",
      undefined,
      { retryAfterSeconds },
    );
  }

  if (user.status !== "active") {
    await writeLoginAudit({
      user,
      role,
      ...context,
      result: "denied",
      reason: "account_unavailable",
    });
    throw new ApiError(
      403,
      "ACCOUNT_UNAVAILABLE",
      "This account is not available for login.",
    );
  }

  const authenticatedUser = await User.findOneAndUpdate(
    {
      _id: user._id,
      role,
      status: "active",
      "auth.credentialVersion": user.auth.credentialVersion,
      $or: [
        { "auth.lockedUntil": { $exists: false } },
        { "auth.lockedUntil": null },
        { "auth.lockedUntil": { $lte: now } },
      ],
    },
    {
      $set: {
        "auth.failedLoginAttempts": 0,
        "auth.lastLoginAt": now,
      },
      $unset: { "auth.lockedUntil": 1 },
    },
    { new: true },
  );

  if (!authenticatedUser) {
    await writeLoginAudit({
      user,
      role,
      ...context,
      result: "denied",
      reason: "account_changed",
    });
    throw new ApiError(
      403,
      "ACCOUNT_UNAVAILABLE",
      "This account is not available for login.",
    );
  }

  await writeLoginAudit({
    user: authenticatedUser,
    role,
    ...context,
    result: "success",
    reason: "credentials_verified",
  });

  return {
    user: toSafeUser(authenticatedUser),
    tokens: {
      accessToken: createAccessToken(authenticatedUser, {
        ttlSeconds: rememberMe
          ? env.jwtRememberedTtlSeconds
          : env.jwtAccessTtlSeconds,
      }),
      tokenType: "Bearer",
      expiresInSeconds: rememberMe
        ? env.jwtRememberedTtlSeconds
        : env.jwtAccessTtlSeconds,
    },
  };
}

async function loginForRole({
  role,
  identifierFilter,
  identifierLabel,
  input,
  context,
}) {
  const user = await User.findOne({ role, ...identifierFilter }).select(
    "+auth.passwordHash",
  );
  return finishLogin({ user, role, identifierLabel, input, context });
}

async function loginUnified(input, context) {
  const identifierField = {
    email: "profile.emailNormalized",
    phone: "profile.phoneE164",
    username: "profile.usernameNormalized",
  }[input.identifierType];
  const role = input.identifierType === "username" ? "secondary" : undefined;
  const user = await User.findOne({
    ...(role ? { role } : {}),
    [identifierField]: input.identifier,
  }).select("+auth.passwordHash");

  return finishLogin({
    user,
    role:
      user?.role ||
      role ||
      (input.identifierType === "email" ? "admin" : "primary"),
    identifierLabel: input.identifierType,
    input,
    context,
    rememberMe: input.rememberMe,
  });
}

async function loginPrimary(input, context) {
  return loginForRole({
    role: "primary",
    identifierFilter: { "profile.phoneE164": input.phone },
    identifierLabel: "phone number",
    input,
    context,
  });
}

async function loginSecondary(input, context) {
  return loginForRole({
    role: "secondary",
    identifierFilter: { "profile.usernameNormalized": input.username },
    identifierLabel: "username",
    input,
    context,
  });
}

async function loginAdmin(input, context) {
  return loginForRole({
    role: "admin",
    identifierFilter: { "profile.emailNormalized": input.email },
    identifierLabel: "email address",
    input,
    context,
  });
}

/**
 * Ends the current session. Access tokens are short-lived and stateless, so
 * logout is recorded for the audit trail and the client discards the token.
 * Session/refresh-token revocation uses the AuthSession model once refresh
 * tokens are issued.
 */
async function logout(actor, context) {
  await auditService.record({
    actorUserId: actor.userId,
    actorRole: actor.role,
    action: "auth.logout",
    targetType: "user",
    targetId: actor.userId,
    result: "success",
    requestId: context.requestId,
    ip: context.ip,
  });

  return { loggedOut: true };
}

/**
 * Changes the caller's own password.
 *
 * Bumping credentialVersion retires every access token issued before this
 * moment, so a password change genuinely ends other sessions.
 */
async function changeOwnPassword(
  { currentPassword, newPassword },
  actor,
  context,
) {
  const user = await User.findById(actor.userId).select("+auth.passwordHash");

  if (!user) {
    throw new ApiError(
      401,
      "INVALID_TOKEN",
      "Your session is not valid. Please log in again.",
    );
  }

  const matches = await bcrypt.compare(currentPassword, user.auth.passwordHash);

  if (!matches) {
    await auditService.record({
      actorUserId: user._id,
      actorRole: user.role,
      action: "auth.password_change",
      targetType: "user",
      targetId: user._id,
      result: "denied",
      requestId: context.requestId,
      ip: context.ip,
      metadata: { reason: "current_password_incorrect" },
    });

    throw new ApiError(
      400,
      "CURRENT_PASSWORD_INCORRECT",
      "Your current password is incorrect.",
      {
        currentPassword: "This password is incorrect.",
      },
    );
  }

  if (await bcrypt.compare(newPassword, user.auth.passwordHash)) {
    throw new ApiError(
      400,
      "PASSWORD_REUSED",
      "Choose a password you have not used before.",
      {
        newPassword: "Choose a different password.",
      },
    );
  }

  const now = new Date();
  user.auth.passwordHash = await bcrypt.hash(newPassword, env.bcryptRounds);
  user.auth.passwordChangedAt = now;
  user.auth.credentialVersion += 1;
  user.auth.mustChangePassword = false;
  user.auth.temporaryPasswordIssuedAt = undefined;
  user.auth.failedLoginAttempts = 0;
  user.auth.lockedUntil = undefined;
  await user.save();

  await auditService.record({
    actorUserId: user._id,
    actorRole: user.role,
    action: "auth.password_change",
    targetType: "user",
    targetId: user._id,
    result: "success",
    requestId: context.requestId,
    ip: context.ip,
  });

  return {
    passwordChanged: true,
    tokens: {
      accessToken: createAccessToken(user),
      tokenType: "Bearer",
      expiresInSeconds: env.jwtAccessTtlSeconds,
    },
  };
}

module.exports = {
  loginUnified,
  loginPrimary,
  loginSecondary,
  loginAdmin,
  logout,
  changeOwnPassword,
};
