const bcrypt = require("bcryptjs");
const mongoose = require("mongoose");
const env = require("../config/env");
const User = require("../models/user.model");
const CareRelationship = require("../models/care-relationship.model");
const CheckInSchedule = require("../models/check-in-schedule.model");
const Device = require("../models/device.model");
const ApiError = require("../utils/api-error");
const auditService = require("./audit.service");
const accessControl = require("./access-control.service");
const { toSafeUser } = require("./user.service");

const CONSENT_POLICY_VERSION = "care-consent-v1";

/**
 * Care connections: the collaborative layer the Investigation Report identifies
 * as research gap 2 (single-caregiver limits in Caring Village and Ianacare).
 *
 * A Primary user provisions a Secondary account and becomes its "owner".
 * Additional caregivers may later be linked as "supporter" -- but only when the
 * Secondary user's own permissions.allowAdditionalCaregivers flag is set, which
 * keeps control of the care network with the person being supported.
 */

/**
 * `counterpart` is the OTHER party in the relationship, from the caller's point
 * of view: the care receiver when a caregiver asks, and the caregiver when the
 * care receiver asks. `secondaryUser` is retained as an alias for the caregiver
 * case so existing caregiver screens keep working.
 */
function toConnectionView(
  relationship,
  counterpart,
  { schedule, viewerRole } = {},
) {
  const counterpartView = counterpart
    ? {
        id: String(counterpart._id),
        fullName: counterpart.profile.fullName,
        username: counterpart.profile.usernameNormalized,
        timezone: counterpart.profile.timezone,
        status: counterpart.status,
        mustChangePassword: Boolean(counterpart.auth?.mustChangePassword),
        lastLoginAt: counterpart.auth?.lastLoginAt,
      }
    : undefined;

  return {
    id: String(relationship._id),
    status: relationship.status,
    careRole: relationship.careRole,
    relationshipLabel: relationship.relationshipLabel,
    permissions: relationship.permissions,
    connectedAt: relationship.consent?.confirmedBySecondaryAt,
    pausedAt: relationship.pausedAt,
    revokedAt: relationship.revokedAt,
    createdAt: relationship.createdAt,
    counterpart: counterpartView,
    // Only meaningful when the viewer is the caregiver; a care receiver asking
    // about their own connections is not looking at a "secondary user".
    secondaryUser: viewerRole === "secondary" ? undefined : counterpartView,
    checkInSchedule: schedule
      ? {
          id: String(schedule._id),
          enabled: schedule.enabled,
          timeMinute: schedule.timeMinute,
          timezone: schedule.timezone,
          reminderLeadMinutes: schedule.reminderLeadMinutes,
          missedAfterMinutes: schedule.missedAfterMinutes,
          missedAlertEnabled: schedule.missedAlertEnabled,
        }
      : undefined,
  };
}

/**
 * Creates the Secondary user, the care relationship, the daily check-in
 * schedule and the accessibility defaults as ONE unit.
 *
 * A transaction is used when the deployment supports it (replica set / Atlas)
 * and skipped on a standalone local mongod, where transactions are unavailable.
 * A partial failure would otherwise leave an orphaned account with no caregiver
 * able to reach it.
 */
async function createSecondaryUser(input, actor, context) {
  const now = new Date();
  const passwordHash = await bcrypt.hash(
    input.temporaryPassword,
    env.bcryptRounds,
  );

  const session = await mongoose.startSession();
  let useTransaction = true;
  try {
    session.startTransaction();
  } catch {
    useTransaction = false;
  }

  const sessionOption = useTransaction ? { session } : {};

  try {
    const [secondaryUser] = await User.create(
      [
        {
          role: "secondary",
          status: "active",
          profile: {
            fullName: input.fullName,
            phoneE164: input.phone,
            usernameNormalized: input.username,
            dateOfBirth: input.dateOfBirth,
            timezone: input.timezone,
          },
          auth: {
            passwordHash,
            // The caregiver keeps control here: if they chose "must change
            // password", the Secondary user swaps this temporary credential for
            // their own at first login and the caregiver never sees it again.
            mustChangePassword: input.mustChangePassword !== false,
            temporaryPasswordIssuedAt: now,
            passwordChangedAt: now,
          },
          createdByUserId: actor.userId,
        },
      ],
      sessionOption,
    );

    const [relationship] = await CareRelationship.create(
      [
        {
          primaryUserId: actor.userId,
          secondaryUserId: secondaryUser._id,
          careRole: "owner",
          relationshipLabel: input.relationshipLabel,
          // The caregiver created this account on the person's behalf and has
          // asserted consent; the flow is recorded rather than assumed silently.
          status: "active",
          consent: {
            assertedByPrimaryAt: now,
            confirmedBySecondaryAt: now,
            policyVersion: CONSENT_POLICY_VERSION,
          },
          permissions: input.permissions || {},
        },
      ],
      sessionOption,
    );

    const [schedule] = await CheckInSchedule.create(
      [
        {
          secondaryUserId: secondaryUser._id,
          managedByRelationshipId: relationship._id,
          enabled: true,
          timezone: input.timezone,
          timeMinute: input.checkIn?.timeMinute ?? 480,
          reminderLeadMinutes: input.checkIn?.reminderLeadMinutes ?? 15,
          missedAfterMinutes: input.checkIn?.missedAfterMinutes ?? 60,
          missedAlertEnabled: input.checkIn?.missedAlertEnabled ?? true,
        },
      ],
      sessionOption,
    );

    if (useTransaction) await session.commitTransaction();

    await auditService.record({
      actorUserId: actor.userId,
      actorRole: actor.role,
      action: "care_connection.create",
      targetType: "relationship",
      targetId: relationship._id,
      result: "success",
      requestId: context.requestId,
      ip: context.ip,
      metadata: { secondaryUserId: String(secondaryUser._id) },
    });

    return {
      connection: toConnectionView(relationship, secondaryUser, {
        schedule,
        viewerRole: actor.role,
      }),
      // Returned exactly once so the caregiver can hand it over. It is never
      // stored in plain text and never returned by any later read.
      temporaryPassword: input.temporaryPassword,
    };
  } catch (error) {
    if (useTransaction) await session.abortTransaction().catch(() => {});
    throw error;
  } finally {
    await session.endSession();
  }
}

async function listConnections(actor) {
  const query =
    actor.role === "secondary"
      ? { secondaryUserId: actor.userId, status: { $in: ["active", "paused"] } }
      : { primaryUserId: actor.userId, status: { $ne: "revoked" } };

  const relationships = await CareRelationship.find(query).sort({
    createdAt: -1,
  });

  const counterpartIds = relationships.map((item) =>
    actor.role === "secondary" ? item.primaryUserId : item.secondaryUserId,
  );

  const [users, schedules] = await Promise.all([
    User.find({ _id: { $in: counterpartIds } }).select(
      "role status profile auth.lastLoginAt auth.mustChangePassword",
    ),
    actor.role === "secondary"
      ? []
      : CheckInSchedule.find({
          secondaryUserId: { $in: counterpartIds },
          enabled: true,
        }),
  ]);

  const usersById = new Map(users.map((user) => [String(user._id), user]));
  const schedulesBySecondary = new Map(
    (schedules || []).map((item) => [String(item.secondaryUserId), item]),
  );

  return relationships.map((relationship) => {
    // The counterpart id depends on who is asking. Looking this up by
    // secondaryUserId regardless would return the CALLER to a care receiver,
    // and undefined for the caregiver they actually wanted to see.
    const counterpartId =
      actor.role === "secondary"
        ? relationship.primaryUserId
        : relationship.secondaryUserId;

    return toConnectionView(
      relationship,
      usersById.get(String(counterpartId)),
      {
        schedule: schedulesBySecondary.get(
          String(relationship.secondaryUserId),
        ),
        viewerRole: actor.role,
      },
    );
  });
}

async function getConnection(relationshipId, actor) {
  const { relationship } = await accessControl.requireRelationshipById(
    relationshipId,
    actor,
  );

  const counterpartId =
    actor.role === "secondary"
      ? relationship.primaryUserId
      : relationship.secondaryUserId;

  const [counterpart, schedule] = await Promise.all([
    User.findById(counterpartId).select(
      "role status profile auth.lastLoginAt auth.mustChangePassword",
    ),
    CheckInSchedule.findOne({
      secondaryUserId: relationship.secondaryUserId,
      enabled: true,
    }),
  ]);

  return toConnectionView(relationship, counterpart, {
    schedule,
    viewerRole: actor.role,
  });
}

/**
 * Permission changes are owner-controlled: only the Secondary user whose data
 * is being shared may widen or narrow what a caregiver sees. A Primary user
 * calling this would be granting themselves access, so it is refused.
 */
async function updatePermissions(relationshipId, input, actor, context) {
  const { relationship, isSecondary } =
    await accessControl.requireRelationshipById(relationshipId, actor, {});

  if (!isSecondary) {
    throw new ApiError(
      403,
      "PERMISSION_OWNER_ONLY",
      "Only the person being supported can change what is shared.",
    );
  }

  Object.assign(relationship.permissions, input.permissions);
  await relationship.save();

  await auditService.record({
    actorUserId: actor.userId,
    actorRole: actor.role,
    action: "care_connection.update_permissions",
    targetType: "relationship",
    targetId: relationship._id,
    result: "success",
    requestId: context.requestId,
    ip: context.ip,
    metadata: { changed: Object.keys(input.permissions).join(",") },
  });

  return {
    id: String(relationship._id),
    permissions: relationship.permissions,
  };
}

/**
 * Pause, resume or revoke a connection. Either participant may act: a caregiver
 * may pause their own involvement, and the supported person may revoke access
 * at any time without going through the caregiver.
 */
async function updateStatus(relationshipId, input, actor, context) {
  const { relationship } = await accessControl.requireRelationshipById(
    relationshipId,
    actor,
    {},
  );
  const now = new Date();

  if (input.status === "paused") {
    relationship.status = "paused";
    relationship.pausedAt = now;
    relationship.pausedByUserId = actor.userId;
  } else if (input.status === "active") {
    relationship.status = "active";
    relationship.pausedAt = undefined;
    relationship.pausedByUserId = undefined;
  } else {
    relationship.status = "revoked";
    relationship.revokedAt = now;
    relationship.consent.revokedAt = now;
  }

  await relationship.save();

  await auditService.record({
    actorUserId: actor.userId,
    actorRole: actor.role,
    action: `care_connection.${input.status}`,
    targetType: "relationship",
    targetId: relationship._id,
    result: "success",
    requestId: context.requestId,
    ip: context.ip,
  });

  return { id: String(relationship._id), status: relationship.status };
}

/**
 * Issues a new temporary password for a Secondary user.
 *
 * Requires the manageCredentials permission, which is OFF by default: helping
 * someone back into their account is a real need, but it is also the single
 * most sensitive caregiver capability, so it is opt-in rather than automatic.
 */
async function resetSecondaryPassword(
  relationshipId,
  temporaryPassword,
  actor,
  context,
) {
  const { relationship } = await accessControl.requireRelationshipById(
    relationshipId,
    actor,
    {
      permission: "manageCredentials",
    },
  );

  const secondaryUser = await User.findById(
    relationship.secondaryUserId,
  ).select(
    "+auth.passwordHash +auth.mustChangePassword +auth.temporaryPasswordIssuedAt +auth.passwordChangedAt +auth.credentialVersion +auth.failedLoginAttempts +auth.lockedUntil role status profile",
  );
  if (!secondaryUser) accessControl.denyAsNotFound();

  const now = new Date();
  secondaryUser.auth.passwordHash = await bcrypt.hash(
    temporaryPassword,
    env.bcryptRounds,
  );
  secondaryUser.auth.mustChangePassword = true;
  secondaryUser.auth.temporaryPasswordIssuedAt = now;
  secondaryUser.auth.passwordChangedAt = now;
  secondaryUser.auth.credentialVersion =
    (secondaryUser.auth.credentialVersion || 0) + 1;
  secondaryUser.auth.failedLoginAttempts = 0;
  secondaryUser.auth.lockedUntil = undefined;
  await secondaryUser.save();

  await auditService.record({
    actorUserId: actor.userId,
    actorRole: actor.role,
    action: "care_connection.reset_secondary_password",
    targetType: "user",
    targetId: secondaryUser._id,
    result: "success",
    requestId: context.requestId,
    ip: context.ip,
  });

  return { temporaryPassword, user: toSafeUser(secondaryUser) };
}

/**
 * Accessibility settings are stored per device so they follow the person's
 * phone. Reads merge across their devices with the most recently seen winning.
 */
async function getAccessibility(secondaryUserId, actor) {
  await accessControl.requireRelationshipWithSecondary(secondaryUserId, actor);

  const device = await Device.findOne({
    userId: secondaryUserId,
    status: "active",
  }).sort({
    lastSeenAt: -1,
  });

  return (
    device?.accessibility ||
    Device.schema.path("accessibility").defaultValue ||
    {}
  );
}

/**
 * A caregiver (Primary user) can update basic profile fields on a Secondary
 * user they own. Limited to fullName, relationshipLabel, phone, and dateOfBirth.
 * Username and password go through dedicated credential-management paths.
 */
async function updateSecondaryProfile(relationshipId, body, actor, context) {
  const { relationship } = await accessControl.requireRelationshipById(
    relationshipId,
    actor,
    {},
  );

  if (relationship.careRole !== "owner") {
    throw new ApiError(
      403,
      "OWNER_ONLY",
      "Only the owner of this care connection can update the care receiver's profile.",
    );
  }

  const secondaryUser = await User.findById(relationship.secondaryUserId).select(
    "role status profile createdByUserId __v",
  );
  if (!secondaryUser || secondaryUser.status === "deleted") {
    accessControl.denyAsNotFound();
  }

  const allowed = ["fullName", "phone", "dateOfBirth"];
  const updates = {};
  for (const field of allowed) {
    if (body[field] !== undefined) updates[field] = body[field];
  }

  const profilePathByField = {
    fullName: "fullName",
    phone: "phoneE164",
    dateOfBirth: "dateOfBirth",
  };
  for (const [field, profilePath] of Object.entries(profilePathByField)) {
    if (updates[field] !== undefined) {
      secondaryUser.set(`profile.${profilePath}`, updates[field] || undefined);
    }
  }

  if (body.relationshipLabel !== undefined) {
    if (typeof body.relationshipLabel !== "string" || !body.relationshipLabel.trim()) {
      throw new ApiError(400, "VALIDATION_ERROR", "Some fields are invalid.", {
        relationshipLabel: "Relationship label is required.",
      });
    }
    relationship.relationshipLabel = body.relationshipLabel.trim();
    await relationship.save();
  }

  await secondaryUser.save();

  await auditService.record({
    actorUserId: actor.userId,
    actorRole: actor.role,
    action: "care_connection.update_secondary_profile",
    targetType: "user",
    targetId: secondaryUser._id,
    result: "success",
    requestId: context.requestId,
    ip: context.ip,
    metadata: { changed: Object.keys(updates).join(",") },
  });

  return {
    secondaryUser: {
      id: String(secondaryUser._id),
      fullName: secondaryUser.profile.fullName,
      phone: secondaryUser.profile.phoneE164,
      dateOfBirth: secondaryUser.profile.dateOfBirth
        ? new Date(secondaryUser.profile.dateOfBirth).toISOString().slice(0, 10)
        : undefined,
    },
    relationshipLabel: relationship.relationshipLabel,
  };
}

module.exports = {
  createSecondaryUser,
  listConnections,
  getConnection,
  updatePermissions,
  updateStatus,
  resetSecondaryPassword,
  getAccessibility,
  updateSecondaryProfile,
  toConnectionView,
  CONSENT_POLICY_VERSION,
};
