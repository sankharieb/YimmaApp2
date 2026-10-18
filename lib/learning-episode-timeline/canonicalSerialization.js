"use strict";

const crypto = require("crypto");

function canonicalize(value) {
  if (Array.isArray(value)) return value.map(canonicalize);
  if (value && typeof value === "object") return Object.keys(value).sort().reduce((result, key) => {
    result[key] = canonicalize(value[key]);
    return result;
  }, {});
  return value;
}

function stableStringify(value) { return JSON.stringify(canonicalize(value)); }
function sha256(value) { return crypto.createHash("sha256").update(stableStringify(value)).digest("hex"); }
function timelineSemanticContent(value) {
  const { timelineId, integrity, ...content } = value;
  return content;
}
function timelineFingerprint(value) { return sha256(timelineSemanticContent(value)); }

module.exports = { canonicalize, stableStringify, sha256, timelineSemanticContent, timelineFingerprint };
