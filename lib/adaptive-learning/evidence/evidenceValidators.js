"use strict";
const { validateLearningEvidence, ERROR_CODES } = require("../validators");
const { SOURCE_TYPES, MAPPING_CONFIDENCE, NOT_APPLICABLE_PROMPT } = require("./evidenceConstants");
const { SCAFFOLDING_LEVELS } = require("../constants");
const EVIDENCE_ERROR_CODES = Object.freeze({ ...ERROR_CODES, COMPLETION_OVERCLAIM: "COMPLETION_OVERCLAIM", IDENTIFIER_ROLE_COLLISION: "IDENTIFIER_ROLE_COLLISION", PROVENANCE_INCOMPLETE: "PROVENANCE_INCOMPLETE", SECRET_CONTAMINATION: "SECRET_CONTAMINATION" });
function add(errors, code, path, message) { errors.push({ code, path, message }); }
function walk(value, visit, path = "$") { if (!value || typeof value !== "object") return; Object.entries(value).forEach(([key, child]) => { const next = `${path}.${key}`; visit(key, child, next); if (child && typeof child === "object") walk(child, visit, next); }); }
function validateEvidenceForRepository(value) {
  const base = validateLearningEvidence(value); const errors = [...base.errors]; const provenance = value?.provenance;
  if (value?.promptLevel !== NOT_APPLICABLE_PROMPT && !SCAFFOLDING_LEVELS.includes(value?.promptLevel)) add(errors, ERROR_CODES.INVALID_VALUE, "$.promptLevel", "Unsupported canonical prompt level");
  if (["EXPOSURE", "SESSION_COMPLETION"].includes(value?.evidenceType)) {
    if (value.independenceLevel !== "NOT_OBSERVED" || value.correctness !== "NOT_ASSESSED" || !["EXPOSURE_ONLY", "SESSION_COMPLETED"].includes(value.completionQuality)) add(errors, EVIDENCE_ERROR_CODES.COMPLETION_OVERCLAIM, "$", "Playback completion can record exposure/session completion only");
    if (value.promptLevel !== NOT_APPLICABLE_PROMPT) add(errors, EVIDENCE_ERROR_CODES.COMPLETION_OVERCLAIM, "$.promptLevel", "Exposure cannot claim a performance prompt level");
  }
  if (value?.evidenceType === "GENERALIZATION_PROBE" && (!Array.isArray(value.generalizationDimensions) || value.generalizationDimensions.length === 0)) add(errors, ERROR_CODES.UNTYPED_GENERALIZATION, "$.generalizationDimensions", "Generalization probes require at least one typed context dimension");
  const ids = [value?.learningGoalId, value?.missionId, value?.episodeId, value?.sessionId, value?.attemptId, value?.evidenceId].filter(Boolean);
  if (new Set(ids).size !== ids.length) add(errors, EVIDENCE_ERROR_CODES.IDENTIFIER_ROLE_COLLISION, "$", "Goal, mission, episode, session, attempt, and evidence IDs must remain distinct");
  if (!provenance || !SOURCE_TYPES.includes(provenance.sourceType) || typeof provenance.sourceId !== "string" || !provenance.sourceId || typeof provenance.adapterVersion !== "string" || !MAPPING_CONFIDENCE.includes(provenance.mappingConfidence) || !Array.isArray(provenance.fieldsMappedExactly) || !Array.isArray(provenance.fieldsMappedApproximately) || !Array.isArray(provenance.fieldsUnavailable) || typeof provenance.interpretationOccurred !== "boolean" || typeof provenance.systemGenerated !== "boolean") add(errors, EVIDENCE_ERROR_CODES.PROVENANCE_INCOMPLETE, "$.provenance", "Adapter provenance is incomplete");
  walk(value, (key, child, path) => { if (/^(authorization|authToken|accessToken|refreshToken|apiKey|providerSecret|bearer)$/i.test(key) && child) add(errors, EVIDENCE_ERROR_CODES.SECRET_CONTAMINATION, path, "Secrets and auth tokens are forbidden"); if (typeof child === "string" && /^bearer\s+/i.test(child)) add(errors, EVIDENCE_ERROR_CODES.SECRET_CONTAMINATION, path, "Bearer tokens are forbidden"); });
  return { valid: errors.length === 0, errors, value };
}
function assertValidEvidenceForRepository(value) { const result = validateEvidenceForRepository(value); if (!result.valid) { const error = new Error(`LEARNING_EVIDENCE_REJECTED:${result.errors.map((item) => item.code).join(",")}`); error.code = "LEARNING_EVIDENCE_REJECTED"; error.errors = result.errors; throw error; } return value; }
module.exports = { EVIDENCE_ERROR_CODES, validateEvidenceForRepository, assertValidEvidenceForRepository };
