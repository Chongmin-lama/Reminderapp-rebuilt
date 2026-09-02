const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs/promises");
const os = require("node:os");
const path = require("node:path");

process.env.NODE_ENV = "test";
process.env.JWT_ACCESS_SECRET =
  "test-only-secret-that-is-longer-than-thirty-two-characters";

const { detectFileType, isImage, isAudio } = require("../src/services/storage/file-type");
const { createLocalDriver, SAFE_KEY } = require("../src/services/storage/local.driver");
const { buildStorageKey } = require("../src/services/media.service");

/* ---------------------------- content sniffing ---------------------------- */

const JPEG = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46]);
const PNG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00]);
const WEBP = Buffer.concat([
  Buffer.from("RIFF"),
  Buffer.from([0x00, 0x00, 0x00, 0x00]),
  Buffer.from("WEBP"),
]);

test("real image formats are detected from their magic bytes", () => {
  assert.equal(detectFileType(JPEG).mimeType, "image/jpeg");
  assert.equal(detectFileType(PNG).mimeType, "image/png");
  assert.equal(detectFileType(WEBP).mimeType, "image/webp");
});

test("a script renamed to .jpg is rejected", () => {
  // The classic upload attack: the Content-Type header claims image/jpeg but
  // the bytes are executable. The header is a claim; the bytes are evidence.
  const script = Buffer.from("#!/bin/sh\nrm -rf /\n");
  assert.equal(detectFileType(script), null);
});

test("an HTML payload is rejected", () => {
  const html = Buffer.from("<html><script>alert(1)</script></html>");
  assert.equal(detectFileType(html), null);
});

test("a truncated or empty file is rejected rather than guessed", () => {
  assert.equal(detectFileType(Buffer.alloc(0)), null);
  assert.equal(detectFileType(Buffer.from([0xff])), null);
  assert.equal(detectFileType("not a buffer"), null);
});

test("a RIFF container that is not WEBP or WAV is not accepted as either", () => {
  // RIFF alone is ambiguous (AVI is also RIFF), so the second marker matters.
  const riffAvi = Buffer.concat([
    Buffer.from("RIFF"),
    Buffer.from([0, 0, 0, 0]),
    Buffer.from("AVI "),
  ]);
  assert.equal(detectFileType(riffAvi), null);
});

test("audio and image types are classified into the right groups", () => {
  assert.equal(isImage("image/png"), true);
  assert.equal(isImage("audio/mpeg"), false);
  assert.equal(isAudio("audio/mp4"), true);
  assert.equal(isAudio("image/jpeg"), false);
  // An unlisted type belongs to neither group: allowlist, not blocklist.
  assert.equal(isImage("image/svg+xml"), false);
  assert.equal(isAudio("audio/ogg"), false);
});

/* ------------------------------ storage keys ------------------------------ */

test("storage keys are server-generated and contain no client filename", () => {
  const key = buildStorageKey("completion_proof", "jpg", new Date("2026-06-15T00:00:00Z"));

  assert.match(key, /^completion_proof\/2026\/06\/[0-9a-f-]{36}\.jpg$/);
  assert.ok(SAFE_KEY.test(key));
});

test("path traversal in a storage key is refused", async () => {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), "carecheck-storage-"));
  const driver = createLocalDriver({ rootPath: root });

  const attacks = [
    "../../../etc/passwd",
    "completion_proof/../../../etc/passwd.jpg",
    "/etc/passwd.jpg",
    "..%2F..%2Fetc%2Fpasswd.jpg",
  ];

  for (const key of attacks) {
    await assert.rejects(
      driver.put(key, Buffer.from("x")),
      /Unsafe storage key|escapes the upload root/,
      `${key} should be refused`
    );
  }

  await fs.rm(root, { recursive: true, force: true });
});

test("a valid key writes, reads and deletes inside the upload root", async () => {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), "carecheck-storage-"));
  const driver = createLocalDriver({ rootPath: root });
  const key = buildStorageKey("voice_reminder", "m4a");

  await driver.put(key, Buffer.from("audio-bytes"));
  assert.equal(await driver.exists(key), true);
  assert.equal((await driver.get(key)).toString(), "audio-bytes");

  // The file really is inside the root, not somewhere else on disk.
  const written = path.resolve(root, key);
  assert.ok(written.startsWith(root + path.sep));

  await driver.remove(key);
  assert.equal(await driver.exists(key), false);

  await fs.rm(root, { recursive: true, force: true });
});

test("removing a file that does not exist is not an error", async () => {
  const root = await fs.mkdtemp(path.join(os.tmpdir(), "carecheck-storage-"));
  const driver = createLocalDriver({ rootPath: root });

  await driver.remove("voice_reminder/2026/06/00000000-0000-0000-0000-000000000000.m4a");

  await fs.rm(root, { recursive: true, force: true });
});

test("a key cannot overwrite an existing file", async () => {
  // Written with the exclusive flag, so a key collision fails loudly instead of
  // silently replacing someone else's upload.
  const root = await fs.mkdtemp(path.join(os.tmpdir(), "carecheck-storage-"));
  const driver = createLocalDriver({ rootPath: root });
  const key = buildStorageKey("profile_image", "png");

  await driver.put(key, Buffer.from("first"));
  await assert.rejects(driver.put(key, Buffer.from("second")), (error) => error.code === "EEXIST");

  await fs.rm(root, { recursive: true, force: true });
});
