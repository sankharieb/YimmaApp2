"use strict";

const path = require("path");
const { CERTIFICATION_STATUSES } = require("./types");

const PROVIDER_CONTAMINATION_TERMS = Object.freeze([
  "openai",
  "leonardo",
  "runway",
  "sora",
  "kling",
  "gpt",
  "prompt",
]);

function clone(value) {
  return JSON.parse(JSON.stringify(value));
}

function ensureObject(value, label) {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    throw new Error(`${label} must be an object.`);
  }
  return value;
}

function ensureArray(value, label) {
  if (!Array.isArray(value)) {
    throw new Error(`${label} must be an array.`);
  }
  return value;
}

function normalizeStatus(status) {
  if (!Object.values(CERTIFICATION_STATUSES).includes(status)) {
    throw new Error(`Invalid certification status: ${status}`);
  }
  return status;
}

function summarizeStatuses(items) {
  if (items.some((item) => item.status === CERTIFICATION_STATUSES.FAIL)) {
    return CERTIFICATION_STATUSES.FAIL;
  }
  if (items.some((item) => item.status === CERTIFICATION_STATUSES.WARN)) {
    return CERTIFICATION_STATUSES.WARN;
  }
  return CERTIFICATION_STATUSES.PASS;
}

function getCertificationRunRoot(dataRoot, certificationRunId) {
  return path.join(dataRoot, certificationRunId);
}

function scanValueForTerms(value, terms, findings, pathLabel) {
  if (typeof value === "string") {
    const normalized = value.toLowerCase();
    for (const term of terms) {
      if (normalized.includes(term)) {
        findings.push({
          term,
          path: pathLabel,
          value,
        });
      }
    }
    return;
  }

  if (Array.isArray(value)) {
    value.forEach((entry, index) => scanValueForTerms(entry, terms, findings, `${pathLabel}[${index}]`));
    return;
  }

  if (value && typeof value === "object") {
    Object.entries(value).forEach(([key, entry]) => {
      scanValueForTerms(entry, terms, findings, `${pathLabel}.${key}`);
    });
  }
}

function findProviderContamination(value) {
  const findings = [];
  scanValueForTerms(value, PROVIDER_CONTAMINATION_TERMS, findings, "root");
  return findings;
}

module.exports = {
  PROVIDER_CONTAMINATION_TERMS,
  clone,
  ensureObject,
  ensureArray,
  normalizeStatus,
  summarizeStatuses,
  getCertificationRunRoot,
  findProviderContamination,
};
