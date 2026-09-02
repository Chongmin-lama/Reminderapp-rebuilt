/**
 * Read-only compatibility audit for existing User documents.
 * It reports counts only and never prints identifiers or personal data.
 */
const mongoose = require("mongoose");
const {
  connectDatabase,
  disconnectDatabase,
} = require("../src/config/database");

const phonePattern = /^\+[1-9]\d{6,14}$/;
const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const usernamePattern = /^[a-z0-9][a-z0-9._-]{2,29}$/;
const validRoles = new Set(["admin", "primary", "secondary"]);
const validStatuses = new Set([
  "active",
  "login_disabled",
  "suspended",
  "deletion_requested",
  "deleted",
]);

function validTimezone(value) {
  try {
    new Intl.DateTimeFormat("en-US", { timeZone: value }).format();
    return true;
  } catch {
    return false;
  }
}

async function auditUsers() {
  await connectDatabase();

  try {
    const users = await mongoose.connection
      .collection("users")
      .find(
        {},
        {
          projection: {
            role: 1,
            status: 1,
            "profile.phoneE164": 1,
            "profile.emailNormalized": 1,
            "profile.usernameNormalized": 1,
            "profile.dateOfBirth": 1,
            "profile.timezone": 1,
          },
        }
      )
      .toArray();

    const issues = {
      invalidRole: 0,
      invalidStatus: 0,
      invalidTimezone: 0,
      primaryMissingOrInvalidPhone: 0,
      primaryMissingOrInvalidEmail: 0,
      secondaryMissingOrInvalidUsername: 0,
      adminMissingOrInvalidEmail: 0,
      dateOfBirthOnNonSecondary: 0,
    };

    for (const user of users) {
      const profile = user.profile || {};
      if (!validRoles.has(user.role)) issues.invalidRole += 1;
      if (!validStatuses.has(user.status)) issues.invalidStatus += 1;
      if (!validTimezone(profile.timezone)) issues.invalidTimezone += 1;

      if (user.role === "primary") {
        if (!phonePattern.test(profile.phoneE164 || "")) {
          issues.primaryMissingOrInvalidPhone += 1;
        }
        if (!emailPattern.test(profile.emailNormalized || "")) {
          issues.primaryMissingOrInvalidEmail += 1;
        }
      }
      if (
        user.role === "secondary" &&
        !usernamePattern.test(profile.usernameNormalized || "")
      ) {
        issues.secondaryMissingOrInvalidUsername += 1;
      }
      if (
        user.role === "admin" &&
        !emailPattern.test(profile.emailNormalized || "")
      ) {
        issues.adminMissingOrInvalidEmail += 1;
      }
      if (user.role !== "secondary" && profile.dateOfBirth) {
        issues.dateOfBirthOnNonSecondary += 1;
      }
    }

    const issueCount = Object.values(issues).reduce(
      (total, count) => total + count,
      0
    );

    console.log(JSON.stringify({ totalUsers: users.length, issueCount, issues }, null, 2));
    if (issueCount > 0) process.exitCode = 2;
  } finally {
    await disconnectDatabase();
  }
}

if (require.main === module) {
  auditUsers().catch((error) => {
    console.error(`User audit failed: ${error.message}`);
    process.exitCode = 1;
  });
}

module.exports = { auditUsers };
