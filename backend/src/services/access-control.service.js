const CareRelationship = require("../models/care-relationship.model");
const ApiError = require("../utils/api-error");

/**
 * Resource-level authorization.
 *
 * Roles alone are not enough: being a Primary user does not entitle you to
 * ANOTHER Primary user's care receivers. Every read or write that touches a
 * Secondary user's data resolves an ACTIVE CareRelationship here first, and
 * then checks the specific permission flag the Secondary user has granted.
 *
 * Investigation Report mapping:
 *  - Research gap 5 (data privacy / privacy by design)
 *  - Survey: 42.4% of respondents would share only SELECTED information with a
 *    specific family member, which is why permissions are per-flag rather than
 *    a single "connected = sees everything" switch.
 */

const NOT_FOUND = () =>
  new ApiError(
    404,
    "RESOURCE_NOT_FOUND",
    "That item does not exist or is not available to you."
  );

/**
 * Deliberately returns 404, not 403, for a relationship that exists but does
 * not belong to the caller. A 403 would confirm the record exists and leak the
 * existence of another care network.
 */
function denyAsNotFound() {
  throw NOT_FOUND();
}

function permissionDenied(permission) {
  return new ApiError(
    403,
    "PERMISSION_NOT_GRANTED",
    "The person you support has not shared this information with you.",
    undefined,
    { permission }
  );
}

/**
 * Loads an active relationship by id and asserts the caller is a participant.
 */
async function requireRelationshipById(relationshipId, actor, { permission } = {}) {
  const relationship = await CareRelationship.findById(relationshipId);
  if (!relationship) denyAsNotFound();

  return assertParticipant(relationship, actor, { permission });
}

/**
 * Asserts that `actor` participates in `relationship`, that the relationship is
 * usable, and (for a Primary caller) that the requested permission is granted.
 */
function assertParticipant(relationship, actor, { permission, allowPaused = false } = {}) {
  const actorId = String(actor.userId || actor._id);
  const isPrimary = String(relationship.primaryUserId) === actorId;
  const isSecondary = String(relationship.secondaryUserId) === actorId;

  if (!isPrimary && !isSecondary) denyAsNotFound();

  if (relationship.status === "revoked") denyAsNotFound();

  if (relationship.status === "pending_consent") {
    throw new ApiError(
      409,
      "CONNECTION_NOT_CONFIRMED",
      "This connection has not been confirmed yet."
    );
  }

  if (relationship.status === "paused" && !allowPaused) {
    throw new ApiError(
      409,
      "CONNECTION_PAUSED",
      "This connection is paused. Resume it to continue."
    );
  }

  // A Secondary user always has full access to their own data; permission flags
  // exist to constrain what the CAREGIVER may see, never the owner.
  if (isPrimary && permission && !relationship.permissions?.[permission]) {
    throw permissionDenied(permission);
  }

  return { relationship, isPrimary, isSecondary };
}

/**
 * Resolves the relationship between a Primary caller and a specific Secondary
 * user. Used by every "show me this care receiver's X" endpoint.
 */
async function requireRelationshipWithSecondary(secondaryUserId, actor, { permission } = {}) {
  if (actor.role === "secondary") {
    // A Secondary user may only ever address themselves.
    if (String(actor.userId) !== String(secondaryUserId)) denyAsNotFound();
    return { relationship: null, isPrimary: false, isSecondary: true };
  }

  const relationship = await CareRelationship.findOne({
    primaryUserId: actor.userId,
    secondaryUserId,
    status: { $in: ["active", "paused"] },
  });

  if (!relationship) denyAsNotFound();
  return assertParticipant(relationship, actor, { permission });
}

/**
 * Every Secondary user id the caller may currently read, for dashboard and
 * report queries. Returns [] rather than throwing so an empty caregiver
 * dashboard renders an empty state instead of an error.
 */
async function listAccessibleSecondaryUserIds(actor, { permission } = {}) {
  if (actor.role === "secondary") return [actor.userId];

  const query = { primaryUserId: actor.userId, status: "active" };
  if (permission) query[`permissions.${permission}`] = true;

  const relationships = await CareRelationship.find(query).select("secondaryUserId").lean();
  return relationships.map((item) => item.secondaryUserId);
}

/**
 * Reflection visibility rule, applied at every read path.
 *
 * The reflection text is returned ONLY to its author, or to a caregiver the
 * author explicitly shared that check-in with. Admin never receives it: the
 * Investigation Report's privacy requirement and acceptance tests 19-20.
 */
function canReadReflection(checkIn, actor, relationship) {
  if (String(checkIn.secondaryUserId) === String(actor.userId)) return true;
  if (actor.role === "admin") return false;
  if (checkIn.reflection?.visibility !== "shared") return false;

  const sharedWith = (checkIn.reflection.sharedWithRelationshipIds || []).map(String);
  if (!sharedWith.length) return Boolean(relationship);
  return Boolean(relationship && sharedWith.includes(String(relationship._id)));
}

module.exports = {
  assertParticipant,
  requireRelationshipById,
  requireRelationshipWithSecondary,
  listAccessibleSecondaryUserIds,
  canReadReflection,
  denyAsNotFound,
};
