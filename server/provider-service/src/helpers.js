function toStr(v, fallback = "") {
  if (v === undefined || v === null) return fallback;
  return String(v);
}

function safeArr(v) {
  return Array.isArray(v) ? v : [];
}

function uniqStrings(values, limit = 8) {
  const seen = new Set();
  const out = [];
  for (const value of safeArr(values)) {
    const item = toStr(value, "").trim().toLowerCase();
    if (!item || seen.has(item)) continue;
    seen.add(item);
    out.push(item);
    if (out.length >= limit) break;
  }
  return out;
}

function cleanSubjectLabel(v) {
  const value = toStr(v, "unknown").trim().toLowerCase();
  if (!value) return "unknown";
  if (value === "face") return "person";
  if (value === "home") return "house";
  if (value === "vehicle" || value === "truck" || value === "automobile" || value === "bus") return "car";
  if (value === "plant" || value === "bloom" || value === "petal") return "flower";
  return value;
}

module.exports = {
  toStr,
  safeArr,
  uniqStrings,
  cleanSubjectLabel,
};
