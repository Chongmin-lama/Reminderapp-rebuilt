const bcrypt = require("bcryptjs");
const mongoose = require("mongoose");

const env = require("../../src/config/env");
const {
  connectDatabase,
  disconnectDatabase,
} = require("../../src/config/database");
const User = require("../../src/models/user.model");

const DEMO = Object.freeze({
  careTaker: {
    fullName: "Sarah Carter",
    phone: "+15550100001",
    email: "sarah.demo@careminder.local",
    password: "CareTaker123!",
  },
  careReceiver: {
    fullName: "Thomas Carter",
    username: "thomas.carter",
    password: "CareReceiver123!",
  },
});

async function seedCareTaker(now) {
  const passwordHash = await bcrypt.hash(
    DEMO.careTaker.password,
    env.bcryptRounds
  );
  let user = await User.findOne({
    "profile.phoneE164": DEMO.careTaker.phone,
  }).select("+auth.passwordHash");

  if (user && user.role !== "primary") {
    throw new Error("The demo Care Taker phone belongs to another role.");
  }

  if (!user) {
    user = new User({
      role: "primary",
      status: "active",
      profile: {
        fullName: DEMO.careTaker.fullName,
        phoneE164: DEMO.careTaker.phone,
        emailNormalized: DEMO.careTaker.email,
        timezone: env.defaultTimezone,
      },
      auth: {
        passwordHash,
        passwordChangedAt: now,
      },
      notificationPreferences: {},
    });
  } else {
    user.status = "active";
    user.profile.fullName = DEMO.careTaker.fullName;
    user.profile.emailNormalized = DEMO.careTaker.email;
    user.profile.timezone = env.defaultTimezone;
    user.auth.passwordHash = passwordHash;
    user.auth.mustChangePassword = false;
    user.auth.passwordChangedAt = now;
    user.auth.failedLoginAttempts = 0;
    user.auth.lockedUntil = undefined;
  }

  await user.save();
  return user;
}

async function seedCareReceiver(careTaker, now) {
  const passwordHash = await bcrypt.hash(
    DEMO.careReceiver.password,
    env.bcryptRounds
  );
  let user = await User.findOne({
    "profile.usernameNormalized": DEMO.careReceiver.username,
  }).select("+auth.passwordHash");

  if (user && user.role !== "secondary") {
    throw new Error("The demo Care Receiver username belongs to another role.");
  }

  if (!user) {
    user = new User({
      role: "secondary",
      status: "active",
      profile: {
        fullName: DEMO.careReceiver.fullName,
        usernameNormalized: DEMO.careReceiver.username,
        timezone: env.defaultTimezone,
      },
      auth: {
        passwordHash,
        mustChangePassword: false,
        passwordChangedAt: now,
      },
      createdByUserId: careTaker._id,
    });
  } else {
    user.status = "active";
    user.profile.fullName = DEMO.careReceiver.fullName;
    user.profile.timezone = env.defaultTimezone;
    user.auth.passwordHash = passwordHash;
    user.auth.mustChangePassword = false;
    user.auth.passwordChangedAt = now;
    user.auth.failedLoginAttempts = 0;
    user.auth.lockedUntil = undefined;
  }

  await user.save();
  return user;
}

async function seedRelationship(careTaker, careReceiver, now) {
  const relationships = mongoose.connection.collection("careRelationships");
  await relationships.updateOne(
    {
      primaryUserId: careTaker._id,
      secondaryUserId: careReceiver._id,
    },
    {
      $set: {
        careRole: "owner",
        relationshipLabel: "Father",
        status: "active",
        consent: {
          assertedByPrimaryAt: now,
          confirmedBySecondaryAt: now,
          policyVersion: "demo-v1",
        },
        permissions: {
          manageCredentials: true,
          manageTasks: true,
          viewTaskStatus: true,
          viewCompletionNotes: true,
          viewCompletionImages: true,
          viewCheckInSummary: true,
          receiveMissedTaskAlerts: true,
          receiveMissedCheckInAlerts: true,
          sendSupportMessages: true,
          allowAdditionalCaregivers: false,
        },
        updatedAt: now,
      },
      $setOnInsert: { createdAt: now },
      $unset: {
        pausedAt: "",
        pausedByUserId: "",
        revokedAt: "",
      },
    },
    { upsert: true }
  );
}

async function main() {
  try {
    await connectDatabase();
    const now = new Date();
    const careTaker = await seedCareTaker(now);
    const careReceiver = await seedCareReceiver(careTaker, now);
    await seedRelationship(careTaker, careReceiver, now);

    console.log("Connected demo users are ready.");
    console.log(`Care Taker phone: ${DEMO.careTaker.phone}`);
    console.log(`Care Taker password: ${DEMO.careTaker.password}`);
    console.log(`Care Receiver username: ${DEMO.careReceiver.username}`);
    console.log(`Care Receiver password: ${DEMO.careReceiver.password}`);
  } finally {
    await disconnectDatabase();
  }
}

if (require.main === module) {
  main().catch((error) => {
    console.error(`Demo seed failed: ${error.message}`);
    process.exitCode = 1;
  });
}

module.exports = { DEMO, main };
