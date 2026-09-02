const jwt = require("jsonwebtoken");
const User = require("../models/user.model");
const ApiError = require("../utils/api-error");
const { verifyAccessToken } = require("../utils/access-token");

/**
 * Authentication and role authorization.
 *
 * Before this middleware existed the API signed JWTs at login and then never
 * verified one: `/api/v1/users` was gated only by an env flag, and the mobile
 * app's admin screen navigated to /admin without calling the server at all.
 *
 * Every protected endpoint now enforces three separate checks:
 *   1. requireAuth      -- the token is valid and the account is still active
 *   2. requireRole      -- the role is allowed to use this endpoint
 *   3. access-control   -- the specific resource belongs to this user
 *                          (services/access-control.service.js, applied in the
 *                          service layer where the resource is known)
 */

function readBearerToken(req) {
  const header = req.get("authorization");
  if (!header) return null;

  const [scheme, token] = header.split(" ");
  if (!token || scheme.toLowerCase() !== "bearer") return null;
  return token.trim() || null;
}

function invalidTokenError(message = "Your session is not valid. Please log in again.") {
  return new ApiError(401, "INVALID_TOKEN", message);
}

async function requireAuth(req, res, next) {
  try {
    const token = readBearerToken(req);
    if (!token) {
      throw new ApiError(401, "AUTHENTICATION_REQUIRED", "Sign in to continue.");
    }

    let claims;
    try {
      claims = verifyAccessToken(token);
    } catch (error) {
      if (error instanceof jwt.TokenExpiredError) {
        throw new ApiError(401, "TOKEN_EXPIRED", "Your session has expired. Please log in again.");
      }
      throw invalidTokenError();
    }

    const user = await User.findById(claims.sub).select(
      "role status profile auth.credentialVersion auth.mustChangePassword notificationPreferences"
    );

    if (!user) throw invalidTokenError();

    // A suspended or deleted account must lose access immediately, even while
    // it still holds a token that has not expired.
    if (user.status !== "active") {
      throw new ApiError(
        403,
        "ACCOUNT_UNAVAILABLE",
        "This account is not available. Contact support if you think this is wrong."
      );
    }

    // Password change / forced reset bumps credentialVersion, which retires
    // every token issued before it.
    if (claims.ver !== user.auth.credentialVersion) {
      throw invalidTokenError("Your session ended because the password changed.");
    }

    // The token's role claim must still match the stored role.
    if (claims.role !== user.role) throw invalidTokenError();

    req.user = user;
    req.auth = { userId: String(user._id), role: user.role, tokenId: claims.jti };
    return next();
  } catch (error) {
    return next(error);
  }
}

/**
 * Restricts an endpoint to one or more roles. Always used AFTER requireAuth.
 */
function requireRole(...allowedRoles) {
  const allowed = new Set(allowedRoles.flat());

  return function roleGuard(req, res, next) {
    if (!req.user) {
      return next(new ApiError(401, "AUTHENTICATION_REQUIRED", "Sign in to continue."));
    }

    if (!allowed.has(req.user.role)) {
      return next(
        new ApiError(
          403,
          "ROLE_NOT_PERMITTED",
          "Your account type cannot use this feature."
        )
      );
    }

    return next();
  };
}

/**
 * Blocks normal API use while a temporary password is still in force, so a
 * Secondary user who was given a temporary password must set their own before
 * doing anything else. The password-change endpoint itself skips this guard.
 */
function requirePasswordChanged(req, res, next) {
  if (req.user?.auth?.mustChangePassword) {
    return next(
      new ApiError(
        403,
        "PASSWORD_CHANGE_REQUIRED",
        "Set a new password before continuing."
      )
    );
  }
  return next();
}

module.exports = { requireAuth, requireRole, requirePasswordChanged };
