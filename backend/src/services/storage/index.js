const path = require("node:path");
const env = require("../../config/env");
const { createLocalDriver } = require("./local.driver");

/**
 * Storage driver selection.
 *
 * The Investigation Report names AWS as the deployment target but requires
 * local development to work without it, so the driver is chosen at boot and
 * every caller talks to the interface rather than to a provider.
 *
 * Adding S3 means implementing put/get/remove/exists/getReadUrl in an
 * s3.driver.js and registering it here.
 */

let driver = null;

function getStorageDriver() {
  if (driver) return driver;

  if (env.storageDriver === "s3") {
    throw new Error(
      "The S3 storage driver is not implemented yet. Set STORAGE_DRIVER=local for now."
    );
  }

  driver = createLocalDriver({
    rootPath: path.isAbsolute(env.storageLocalPath)
      ? env.storageLocalPath
      : path.resolve(__dirname, "../../../", env.storageLocalPath),
  });

  return driver;
}

module.exports = { getStorageDriver };
