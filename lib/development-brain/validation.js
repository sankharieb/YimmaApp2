"use strict";

const {
  CHILD_ID_PATTERN,
  OBSERVER_TYPES,
  EVIDENCE_TYPES,
  OBSERVATION_TYPES,
  COMPLETION_STATUSES,
} = require("./types");

function assert(condition, message) {
  if (!condition) {
    throw new Error(message);
  }
}

function isPlainObject(value) {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}

function clone(value) {
  return JSON.parse(JSON.stringify(value));
}

function assertPlainObject(value, label) {
  assert(isPlainObject(value), `${label} must be a plain object`);
}

function assertOptionalArrayOfStrings(value, label) {
  if (value == null) {
    return;
  }
  assert(Array.isArray(value), `${label} must be an array`);
  for (const entry of value) {
    assert(typeof entry === "string", `${label} must contain only strings`);
  }
}

function assertBoundedNumber(value, label, min = 0, max = 1) {
  assert(typeof value === "number" && Number.isFinite(value), `${label} must be a finite number`);
  assert(value >= min && value <= max, `${label} must be between ${min} and ${max}`);
}

function isIsoDateString(value) {
  return typeof value === "string" && !Number.isNaN(Date.parse(value));
}

function assertIsoDateString(value, label) {
  assert(isIsoDateString(value), `${label} must be an ISO-compatible date string`);
}

function normalizeCanonicalSkillId(skillId, knowledgeGraphService) {
  assert(typeof skillId === "string" && skillId.trim(), "skillId is required");
  const canonicalId = knowledgeGraphService.resolveCanonicalId(skillId.trim());
  if (!canonicalId) {
    throw new Error(`Unknown canonical skill ID: ${skillId}`);
  }
  return canonicalId;
}

function normalizeCanonicalSkillIds(skillIds, knowledgeGraphService) {
  assert(Array.isArray(skillIds), "relatedSkillIds must be an array");
  return [...new Set(skillIds.map((skillId) => normalizeCanonicalSkillId(skillId, knowledgeGraphService)))];
}

function validateGraphVersion(graphVersion, knowledgeGraphService) {
  const currentVersion = knowledgeGraphService.getGraphVersion();
  if (graphVersion != null && graphVersion !== currentVersion) {
    throw new Error(`Graph version mismatch: expected ${currentVersion}, received ${graphVersion}`);
  }
  return currentVersion;
}

function validateChildProfileInput(input, options = {}) {
  assertPlainObject(input, "child profile input");
  const partial = options.partial === true;
  const childId = partial ? input.childId || input.id || null : input.childId || input.id;

  if (!partial || childId != null) {
    assert(typeof childId === "string" && CHILD_ID_PATTERN.test(childId), "childId must be lowercase snake_case");
  }

  if (input.displayName != null) {
    assert(typeof input.displayName === "string", "displayName must be a string");
  }
  if (input.birthDate != null) {
    assertIsoDateString(input.birthDate, "birthDate");
  }
  if (input.chronologicalAgeMonths != null) {
    assert(typeof input.chronologicalAgeMonths === "number" && input.chronologicalAgeMonths >= 0, "chronologicalAgeMonths must be a non-negative number");
  }

  const objectFields = [
    "communicationProfile",
    "sensoryProfile",
    "motorProfile",
    "executiveFunctionProfile",
    "socialEmotionalProfile",
    "engagementProfile",
    "reinforcementProfile",
    "profileMetadata",
    "developmentalAgeEstimates",
  ];
  for (const field of objectFields) {
    if (input[field] != null) {
      assertPlainObject(input[field], field);
    }
  }

  assertOptionalArrayOfStrings(input.diagnoses, "diagnoses");
  assertOptionalArrayOfStrings(input.supportNeedsSummary, "supportNeedsSummary");
  assertOptionalArrayOfStrings(input.caregiverNotes, "caregiverNotes");
  assertOptionalArrayOfStrings(input.profileNotes, "profileNotes");

  return clone(input);
}

function inferEvidenceType(observation) {
  if (observation.evidenceType) {
    return observation.evidenceType;
  }

  if (observation.observerType === OBSERVER_TYPES.CAREGIVER) {
    return EVIDENCE_TYPES.CAREGIVER_OBSERVATION;
  }
  if (observation.observerType === OBSERVER_TYPES.THERAPIST) {
    return EVIDENCE_TYPES.THERAPIST_OBSERVATION;
  }
  if (observation.observerType === OBSERVER_TYPES.TEACHER) {
    return EVIDENCE_TYPES.TEACHER_OBSERVATION;
  }
  if (observation.observationType === OBSERVATION_TYPES.REGRESSION) {
    return EVIDENCE_TYPES.REGRESSION_SIGNAL;
  }
  if (observation.observationType === OBSERVATION_TYPES.ENGAGEMENT) {
    return EVIDENCE_TYPES.ENGAGEMENT_SIGNAL;
  }
  return EVIDENCE_TYPES.CAREGIVER_OBSERVATION;
}

function validateObservationInput(observation, knowledgeGraphService) {
  assertPlainObject(observation, "observation");
  assert(typeof observation.observerType === "string", "observerType is required");
  assert(Object.values(OBSERVER_TYPES).includes(observation.observerType), `observerType must be one of: ${Object.values(OBSERVER_TYPES).join(", ")}`);
  assertIsoDateString(observation.observedAt, "observedAt");

  if (observation.observerId != null) {
    assert(typeof observation.observerId === "string", "observerId must be a string");
  }
  if (observation.domain != null) {
    assert(typeof observation.domain === "string", "domain must be a string");
  }
  if (observation.observationType != null) {
    assert(
      Object.values(OBSERVATION_TYPES).includes(observation.observationType),
      `observationType must be one of: ${Object.values(OBSERVATION_TYPES).join(", ")}`
    );
  }
  if (observation.severity != null) {
    assert(["low", "moderate", "high", "unknown"].includes(observation.severity), "severity must be low, moderate, high, or unknown");
  }
  if (observation.confidence != null) {
    assertBoundedNumber(observation.confidence, "confidence");
  }

  const normalizedSkillIds = observation.relatedSkillIds
    ? normalizeCanonicalSkillIds(observation.relatedSkillIds, knowledgeGraphService)
    : [];
  const evidenceType = inferEvidenceType(observation);
  assert(
    Object.values(EVIDENCE_TYPES).includes(evidenceType),
    `evidenceType must be one of: ${Object.values(EVIDENCE_TYPES).join(", ")}`
  );

  if (observation.summary != null) {
    assert(typeof observation.summary === "string", "summary must be a string");
  }
  if (observation.recommendedFollowUp != null) {
    assert(typeof observation.recommendedFollowUp === "string", "recommendedFollowUp must be a string");
  }

  assertOptionalArrayOfStrings(observation.structuredTags, "structuredTags");
  assertOptionalArrayOfStrings(observation.contextTags, "contextTags");
  assertOptionalArrayOfStrings(observation.notes, "notes");

  if (observation.independenceLevel != null) {
    assert(
      ["independent", "gestural_prompt", "verbal_prompt", "physical_prompt", "modeled", "unknown"].includes(observation.independenceLevel),
      "independenceLevel is invalid"
    );
  }
  if (observation.completionQuality != null) {
    assert(
      ["unsuccessful", "partial", "successful", "generalized", "unknown"].includes(observation.completionQuality),
      "completionQuality is invalid"
    );
  }
  if (observation.engagementLevel != null) {
    assert(["positive", "neutral", "negative", "mixed", "unknown"].includes(observation.engagementLevel), "engagementLevel is invalid");
  }

  assert(
    normalizedSkillIds.length > 0 || evidenceType === EVIDENCE_TYPES.ENGAGEMENT_SIGNAL,
    "Observations must reference at least one skill unless they are engagement signals"
  );

  return {
    ...clone(observation),
    evidenceType,
    relatedSkillIds: normalizedSkillIds,
  };
}

function normalizeAssessmentResult(result, assessmentType, completionStatus) {
  if (Object.values(EVIDENCE_TYPES).includes(result)) {
    return result;
  }

  const normalizedAssessmentType = String(assessmentType || "").toLowerCase();
  const normalizedResult = String(result || "").toLowerCase();
  const normalizedCompletionStatus = String(completionStatus || "").toLowerCase();

  if (normalizedCompletionStatus === COMPLETION_STATUSES.REFUSED) {
    return EVIDENCE_TYPES.REFUSAL;
  }
  if (normalizedResult === "generalized" || normalizedResult === "independent" || normalizedAssessmentType.includes("independent")) {
    return EVIDENCE_TYPES.INDEPENDENT_SUCCESS;
  }
  if (normalizedResult === "successful" && normalizedAssessmentType.includes("prompt")) {
    return EVIDENCE_TYPES.PROMPTED_SUCCESS;
  }
  if (normalizedResult === "partial" || normalizedAssessmentType.includes("partial")) {
    return EVIDENCE_TYPES.PARTIAL_SUCCESS;
  }
  if (normalizedResult === "unsuccessful" || normalizedResult === "failed") {
    return EVIDENCE_TYPES.NO_RESPONSE;
  }
  return EVIDENCE_TYPES.PROMPTED_SUCCESS;
}

function validateSessionOutcome(sessionOutcome, knowledgeGraphService) {
  assertPlainObject(sessionOutcome, "sessionOutcome");
  assert(sessionOutcome.contractName === "SessionOutcome", "sessionOutcome.contractName must be SessionOutcome");
  assert(sessionOutcome.contractVersion === "1.0.0", "sessionOutcome.contractVersion must be 1.0.0");
  assertIsoDateString(sessionOutcome.producedAt, "sessionOutcome.producedAt");
  assert(sessionOutcome.producer === "experience_brain", "sessionOutcome.producer must be experience_brain");
  assert(typeof sessionOutcome.childId === "string" && sessionOutcome.childId.trim(), "sessionOutcome.childId is required");
  assert(typeof sessionOutcome.sessionId === "string" && sessionOutcome.sessionId.trim(), "sessionOutcome.sessionId is required");
  assert(Object.values(COMPLETION_STATUSES).includes(sessionOutcome.completionStatus), "sessionOutcome.completionStatus is invalid");
  assertPlainObject(sessionOutcome.lessonOutcomeSummary, "sessionOutcome.lessonOutcomeSummary");
  assert(Array.isArray(sessionOutcome.assessmentEvidence), "sessionOutcome.assessmentEvidence must be an array");
  assertPlainObject(sessionOutcome.engagement, "sessionOutcome.engagement");
  assertPlainObject(sessionOutcome.timing, "sessionOutcome.timing");
  assertIsoDateString(sessionOutcome.timing.startedAt, "sessionOutcome.timing.startedAt");
  assertIsoDateString(sessionOutcome.timing.endedAt, "sessionOutcome.timing.endedAt");
  assert(
    typeof sessionOutcome.timing.durationSeconds === "number" && sessionOutcome.timing.durationSeconds >= 0,
    "sessionOutcome.timing.durationSeconds must be a non-negative number"
  );
  assert(Array.isArray(sessionOutcome.reinforcementDelivered), "sessionOutcome.reinforcementDelivered must be an array");

  const assessmentEvidence = sessionOutcome.assessmentEvidence.map((entry) => {
    assertPlainObject(entry, "assessmentEvidence entry");
    const canonicalSkillId = normalizeCanonicalSkillId(entry.skillId, knowledgeGraphService);
    return {
      ...clone(entry),
      skillId: canonicalSkillId,
      normalizedEvidenceType: normalizeAssessmentResult(entry.result, entry.assessmentType, sessionOutcome.completionStatus),
    };
  });

  return {
    ...clone(sessionOutcome),
    assessmentEvidence,
  };
}

module.exports = {
  clone,
  validateChildProfileInput,
  validateObservationInput,
  validateSessionOutcome,
  validateGraphVersion,
  normalizeCanonicalSkillId,
  normalizeCanonicalSkillIds,
  assertBoundedNumber,
  assertIsoDateString,
  assertPlainObject,
};
