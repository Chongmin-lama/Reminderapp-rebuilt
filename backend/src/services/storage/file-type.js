/**
 * Content sniffing by magic bytes.
 *
 * The Content-Type header on an upload is supplied by the client and can say
 * anything. A file claiming to be image/jpeg while actually being a script is
 * the classic upload attack, so the declared type is only accepted when the
 * first bytes of the file agree with it.
 */

const SIGNATURES = [
  { mimeType: "image/jpeg", extension: "jpg", bytes: [0xff, 0xd8, 0xff] },
  {
    mimeType: "image/png",
    extension: "png",
    bytes: [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a],
  },
  // WEBP is "RIFF????WEBP": bytes 0-3 and 8-11 must both match.
  {
    mimeType: "image/webp",
    extension: "webp",
    bytes: [0x52, 0x49, 0x46, 0x46],
    alsoAt: { offset: 8, bytes: [0x57, 0x45, 0x42, 0x50] },
  },
  // M4A / AAC in an MP4 container: "????ftyp" then a brand.
  {
    mimeType: "audio/mp4",
    extension: "m4a",
    bytes: [0x66, 0x74, 0x79, 0x70],
    offset: 4,
  },
  { mimeType: "audio/mpeg", extension: "mp3", bytes: [0x49, 0x44, 0x33] }, // ID3
  { mimeType: "audio/mpeg", extension: "mp3", bytes: [0xff, 0xfb] }, // raw frame
  {
    mimeType: "audio/wav",
    extension: "wav",
    bytes: [0x52, 0x49, 0x46, 0x46],
    alsoAt: { offset: 8, bytes: [0x57, 0x41, 0x56, 0x45] },
  },
];

function matchesAt(buffer, offset, bytes) {
  if (buffer.length < offset + bytes.length) return false;
  return bytes.every((byte, index) => buffer[offset + index] === byte);
}

/**
 * Returns the detected type, or null when nothing recognisable is found.
 * An unrecognised file is always rejected: an allowlist, never a blocklist.
 */
function detectFileType(buffer) {
  if (!Buffer.isBuffer(buffer) || buffer.length < 4) return null;

  for (const signature of SIGNATURES) {
    const offset = signature.offset || 0;
    if (!matchesAt(buffer, offset, signature.bytes)) continue;
    if (signature.alsoAt && !matchesAt(buffer, signature.alsoAt.offset, signature.alsoAt.bytes)) {
      continue;
    }
    return { mimeType: signature.mimeType, extension: signature.extension };
  }

  return null;
}

const IMAGE_TYPES = new Set(["image/jpeg", "image/png", "image/webp"]);
const AUDIO_TYPES = new Set(["audio/mp4", "audio/mpeg", "audio/wav"]);

function isImage(mimeType) {
  return IMAGE_TYPES.has(mimeType);
}

function isAudio(mimeType) {
  return AUDIO_TYPES.has(mimeType);
}

module.exports = { detectFileType, isImage, isAudio, IMAGE_TYPES, AUDIO_TYPES };
