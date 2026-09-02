function normalizeE164Phone(value) {
  if (typeof value !== "string") return null;

  const normalized = value.trim().replace(/[\s().-]/g, "");
  return /^\+[1-9]\d{6,14}$/.test(normalized) ? normalized : null;
}

module.exports = { normalizeE164Phone };
