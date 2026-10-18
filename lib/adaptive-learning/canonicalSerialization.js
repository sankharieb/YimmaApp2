"use strict";
const crypto = require("crypto");
function normalize(value) { if (Array.isArray(value)) return value.map(normalize); if (value && typeof value === "object") return Object.keys(value).sort().reduce((out, key) => { if (value[key] !== undefined) out[key] = normalize(value[key]); return out; }, {}); return value; }
function canonicalSerialize(value) { return JSON.stringify(normalize(value)); }
function canonicalSha256(value) { return crypto.createHash("sha256").update(canonicalSerialize(value)).digest("hex"); }
function deterministicId(prefix, value) { return `${prefix}_${canonicalSha256(value).slice(0, 24)}`; }
module.exports = { canonicalSerialize, canonicalSha256, deterministicId };
