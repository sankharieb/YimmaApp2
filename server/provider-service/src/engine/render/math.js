function clamp(n, lo, hi) {
  return Math.max(lo, Math.min(hi, n));
}

function lerp(a, b, t) {
  return a + (b - a) * t;
}

function easeInOut(t) {
  const p = clamp(t, 0, 1);
  return p < 0.5 ? 4 * p * p * p : 1 - Math.pow(-2 * p + 2, 3) / 2;
}

function progressWindow(progress, start, end) {
  if (progress <= start) return 0;
  if (progress >= end) return 1;
  return easeInOut((progress - start) / Math.max(0.0001, end - start));
}

function hexToRgb(hex) {
  const normalized = String(hex || "#000000").replace("#", "");
  if (normalized.length !== 6) return { r: 0, g: 0, b: 0 };
  return {
    r: parseInt(normalized.slice(0, 2), 16),
    g: parseInt(normalized.slice(2, 4), 16),
    b: parseInt(normalized.slice(4, 6), 16),
  };
}

function mixHex(a, b, t) {
  const from = hexToRgb(a);
  const to = hexToRgb(b);
  const r = Math.round(lerp(from.r, to.r, t));
  const g = Math.round(lerp(from.g, to.g, t));
  const bCh = Math.round(lerp(from.b, to.b, t));
  return `#${[r, g, bCh].map((value) => value.toString(16).padStart(2, "0")).join("")}`;
}

module.exports = {
  clamp,
  lerp,
  easeInOut,
  progressWindow,
  mixHex,
};
