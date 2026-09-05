const { randomUUID } = require("node:crypto");
const jwt = require("jsonwebtoken");
const env = require("../config/env");

const ALGORITHM = "HS256";

function createAccessToken(user, { ttlSeconds } = {}) {
  return jwt.sign(
    {
      role: user.role,
      ver: user.auth.credentialVersion,
    },
    env.jwtAccessSecret,
    {
      algorithm: ALGORITHM,
      subject: String(user._id),
      jwtid: randomUUID(),
      issuer: env.jwtIssuer,
      audience: env.jwtAudience,
      expiresIn: ttlSeconds || env.jwtAccessTtlSeconds,
    },
  );
}

function verifyAccessToken(token) {
  return jwt.verify(token, env.jwtAccessSecret, {
    algorithms: [ALGORITHM],
    issuer: env.jwtIssuer,
    audience: env.jwtAudience,
  });
}

module.exports = { createAccessToken, verifyAccessToken };
