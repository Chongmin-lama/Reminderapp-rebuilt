const fs = require("node:fs/promises");
const path = require("node:path");

/**
 * Local filesystem storage for development.
 *
 * Implements the same interface as the future S3 driver, so switching provider
 * changes one line of configuration and nothing in the calling code.
 *
 * Keys are always server-generated and are validated before use: a key
 * containing a path separator or ".." must never escape the upload root.
 */

const SAFE_KEY = /^[a-z0-9][a-z0-9/_-]{0,180}\.[a-z0-9]{1,8}$/;

function createLocalDriver({ rootPath }) {
  const root = path.resolve(rootPath);

  function resolveKey(storageKey) {
    if (!SAFE_KEY.test(storageKey)) {
      throw new Error(`Unsafe storage key: ${storageKey}`);
    }

    const resolved = path.resolve(root, storageKey);
    // Defence in depth: even a key that passed the pattern must resolve inside
    // the upload root.
    if (resolved !== root && !resolved.startsWith(root + path.sep)) {
      throw new Error("Storage key escapes the upload root.");
    }
    return resolved;
  }

  return {
    name: "local",

    async put(storageKey, buffer) {
      const destination = resolveKey(storageKey);
      await fs.mkdir(path.dirname(destination), { recursive: true });
      await fs.writeFile(destination, buffer, { flag: "wx" });
      return { provider: "local", storageKey };
    },

    async get(storageKey) {
      return fs.readFile(resolveKey(storageKey));
    },

    async remove(storageKey) {
      try {
        await fs.unlink(resolveKey(storageKey));
      } catch (error) {
        if (error.code !== "ENOENT") throw error;
      }
    },

    async exists(storageKey) {
      try {
        await fs.access(resolveKey(storageKey));
        return true;
      } catch {
        return false;
      }
    },

    /**
     * Local development streams bytes through the API. The S3 driver will
     * return a time-limited signed URL from this same method, so callers do not
     * change.
     */
    async getReadUrl(storageKey) {
      return { kind: "proxy", path: `/api/v1/files/${encodeURIComponent(storageKey)}` };
    },
  };
}

module.exports = { createLocalDriver, SAFE_KEY };
