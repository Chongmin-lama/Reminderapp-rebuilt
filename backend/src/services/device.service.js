const Device = require("../models/device.model");
const ApiError = require("../utils/api-error");
const auditService = require("./audit.service");
const accessControl = require("./access-control.service");

/**
 * Devices and accessibility settings.
 *
 * Accessibility lives on the device rather than the user because the setting
 * describes the screen being read, not the person in the abstract: the same
 * care receiver may use a large tablet at home and a small phone outdoors.
 *
 * Settings are stored server-side so they survive a reinstall, and so a
 * caregiver can see what a care receiver has configured when helping them over
 * the phone -- a real support scenario for the report's target users.
 */

const ACCESSIBILITY_DEFAULTS = Object.freeze({
  largeText: false,
  largeButtons: false,
  highContrast: false,
  simpleNavigation: false,
  reminderVibration: true,
  voiceReminders: false,
  reminderVolume: "medium",
});

function toDeviceView(device) {
  return {
    id: String(device._id),
    installationId: device.installationId,
    platform: device.platform,
    deviceName: device.deviceName,
    manufacturer: device.manufacturer,
    modelName: device.modelName,
    osName: device.osName,
    osVersion: device.osVersion,
    timezone: device.timezone,
    appVersion: device.appVersion,
    status: device.status,
    hasPushToken: Boolean(device.expoPushToken),
    trustedAt: device.trustedAt,
    lastSeenAt: device.lastSeenAt,
    accessibility: {
      ...ACCESSIBILITY_DEFAULTS,
      ...(device.accessibility?.toObject?.() || device.accessibility),
    },
    security: device.security,
  };
}

/**
 * Registers or refreshes the calling user's device.
 *
 * Keyed on installationId, which is unique app-wide. If the same installation
 * is later used by a different account the row is reassigned rather than
 * duplicated, and the push token moves with it so notifications do not go to
 * the previous user.
 */
async function registerDevice(input, actor, context) {
  const existing = await Device.findOne({
    installationId: input.installationId,
  });

  if (existing && String(existing.userId) !== String(actor.userId)) {
    existing.userId = actor.userId;
    existing.expoPushToken = input.expoPushToken;
    existing.status = "active";
    existing.revokedAt = undefined;
    existing.revokedByUserId = undefined;
    // A reassigned device starts from defaults: the previous user's
    // accessibility choices are not this user's.
    existing.accessibility = { ...ACCESSIBILITY_DEFAULTS };
  }

  const device =
    existing ||
    new Device({
      userId: actor.userId,
      installationId: input.installationId,
      accessibility: { ...ACCESSIBILITY_DEFAULTS },
    });

  device.platform = input.platform;
  device.deviceName = input.deviceName;
  device.manufacturer = input.manufacturer;
  device.modelName = input.modelName;
  device.osName = input.osName;
  device.osVersion = input.osVersion;
  device.timezone = input.timezone;
  device.appVersion = input.appVersion;
  device.lastSeenAt = new Date();
  if (input.expoPushToken !== undefined)
    device.expoPushToken = input.expoPushToken;
  if (!device.trustedAt) device.trustedAt = new Date();
  device.status = "active";

  await device.save();

  await auditService.record({
    actorUserId: actor.userId,
    actorRole: actor.role,
    action: "device.register",
    targetType: "device",
    targetId: device._id,
    result: "success",
    requestId: context.requestId,
    ip: context.ip,
    metadata: { platform: device.platform },
  });

  return { device: toDeviceView(device) };
}

/**
 * The caller's own accessibility settings.
 *
 * Falls back to defaults rather than erroring when no device is registered, so
 * the app can render before registration completes.
 */
async function getMyAccessibility(actor) {
  const device = await Device.findOne({
    userId: actor.userId,
    status: "active",
  }).sort({
    lastSeenAt: -1,
  });

  return {
    accessibility: device
      ? {
          ...ACCESSIBILITY_DEFAULTS,
          ...(device.accessibility?.toObject?.() || device.accessibility),
        }
      : { ...ACCESSIBILITY_DEFAULTS },
    deviceId: device ? String(device._id) : null,
  };
}

/**
 * Updates accessibility settings.
 *
 * Only the person using the device may change them. A caregiver can SEE the
 * settings (to help over the phone) but cannot silently reconfigure someone
 * else's screen -- that would be a change the person did not make and cannot
 * explain.
 */
async function updateMyAccessibility(input, actor, context) {
  const device = await Device.findOne({
    userId: actor.userId,
    status: "active",
  }).sort({
    lastSeenAt: -1,
  });

  if (!device) {
    throw new ApiError(
      409,
      "DEVICE_NOT_REGISTERED",
      "Register this device before changing its settings.",
    );
  }

  device.accessibility = {
    ...ACCESSIBILITY_DEFAULTS,
    ...(device.accessibility?.toObject?.() || device.accessibility),
    ...input,
  };
  device.lastSeenAt = new Date();
  await device.save();

  await auditService.record({
    actorUserId: actor.userId,
    actorRole: actor.role,
    action: "device.update_accessibility",
    targetType: "device",
    targetId: device._id,
    result: "success",
    requestId: context.requestId,
    ip: context.ip,
    metadata: { changed: Object.keys(input).join(",") },
  });

  return { accessibility: device.accessibility, deviceId: String(device._id) };
}

async function updateMySecurity(input, actor, context) {
  const device = await Device.findOne({
    userId: actor.userId,
    status: "active",
  }).sort({
    lastSeenAt: -1,
  });

  if (!device) {
    throw new ApiError(
      409,
      "DEVICE_NOT_REGISTERED",
      "Register this device before changing its settings.",
    );
  }

  device.security = { ...device.security, ...input };
  device.lastSeenAt = new Date();
  await device.save();
  await auditService.record({
    actorUserId: actor.userId,
    actorRole: actor.role,
    action: "device.update_security",
    targetType: "device",
    targetId: device._id,
    result: "success",
    requestId: context.requestId,
    ip: context.ip,
  });

  return { security: device.security, deviceId: String(device._id) };
}

/** Devices for the caller, or for a care receiver the caller supports. */
async function listDevices(targetUserId, actor) {
  const userId = targetUserId || actor.userId;

  if (String(userId) !== String(actor.userId)) {
    await accessControl.requireRelationshipWithSecondary(userId, actor);
  }

  const devices = await Device.find({ userId }).sort({ lastSeenAt: -1 });
  return { devices: devices.map(toDeviceView) };
}

/**
 * Revokes a device. Either the owner or a caregiver holding manageCredentials
 * may do this: "remove a trusted device" is a listed caregiver capability, and
 * it is the right response to a lost phone.
 */
async function revokeDevice(deviceId, actor, context) {
  const device = await Device.findById(deviceId);
  if (!device) accessControl.denyAsNotFound();

  const isOwner = String(device.userId) === String(actor.userId);

  if (!isOwner) {
    await accessControl.requireRelationshipWithSecondary(device.userId, actor, {
      permission: "manageCredentials",
    });
  }

  device.status = "revoked";
  device.revokedAt = new Date();
  device.revokedByUserId = actor.userId;
  // The push token is cleared so a revoked device stops receiving alerts.
  device.expoPushToken = undefined;
  await device.save();

  await auditService.record({
    actorUserId: actor.userId,
    actorRole: actor.role,
    action: "device.revoke",
    targetType: "device",
    targetId: device._id,
    result: "success",
    requestId: context.requestId,
    ip: context.ip,
  });

  return { revoked: true };
}

module.exports = {
  registerDevice,
  getMyAccessibility,
  updateMyAccessibility,
  updateMySecurity,
  listDevices,
  revokeDevice,
  toDeviceView,
  ACCESSIBILITY_DEFAULTS,
};
