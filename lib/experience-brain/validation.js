"use strict";

const {
  EXPERIENCE_BRAIN_PRODUCER,
  SESSION_OUTCOME_CONTRACT_NAME,
  SESSION_OUTCOME_CONTRACT_VERSION,
  SESSION_STATES,
  RUNTIME_EVENT_TYPES,
  RUNTIME_DECISION_TYPES,
  ENGAGEMENT_LEVELS,
  FRUSTRATION_LEVELS,
  CAREGIVER_ACTIONS,
  FORBIDDEN_EXPERIENCE_TERMS,
} = require("./types");
const { validateDevelopmentSnapshot, clone } = require("../growth-brain/validation");
const { validatePerformanceBlueprint } = require("../performance-blueprint/validation");

function assert(condition, message) {
  if (!condition) {
    throw new Error(message);
  }
}

function isPlainObject(value) {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}

function assertPlainObject(value, label) {
  assert(isPlainObject(value), `${label} must be a plain object`);
}

function assertArray(value, label) {
  assert(Array.isArray(value), `${label} must be an array`);
}

function assertNonEmptyString(value, label) {
  assert(typeof value === "string" && value.trim().length > 0, `${label} must be a non-empty string`);
}

function assertIsoDateString(value, label) {
  assert(typeof value === "string" && !Number.isNaN(Date.parse(value)), `${label} must be an ISO-compatible date string`);
}

function assertBoundedNumber(value, label, min = 0, max = 1) {
  assert(typeof value === "number" && Number.isFinite(value), `${label} must be a finite number`);
  assert(value >= min && value <= max, `${label} must be between ${min} and ${max}`);
}

function scanForForbiddenTerms(value, hits) {
  if (typeof value === "string") {
    const lower = value.toLowerCase();
    for (const term of FORBIDDEN_EXPERIENCE_TERMS) {
      const matched =
        term === "prompt"
          ? /\bprompt\b/.test(lower)
          : lower.includes(term);
      if (matched) {
        hits.push(term);
      }
    }
    return;
  }

  if (Array.isArray(value)) {
    value.forEach((entry) => scanForForbiddenTerms(entry, hits));
    return;
  }

  if (isPlainObject(value)) {
    Object.values(value).forEach((entry) => scanForForbiddenTerms(entry, hits));
  }
}

function validateExperienceBrainOptions(options = {}) {
  assertPlainObject(options, "options");
  if (options.runtimePolicies != null) {
    assertPlainObject(options.runtimePolicies, "options.runtimePolicies");
  }
  if (options.sessionContext != null) {
    assertPlainObject(options.sessionContext, "options.sessionContext");
  }
  return clone(options);
}

function validateGraphVersionCompatibility(performanceBlueprint, developmentSnapshot, knowledgeGraphService) {
  const graphVersion = knowledgeGraphService.getGraphVersion();
  const performanceGraphVersion = performanceBlueprint.graphVersion || graphVersion;
  const snapshotGraphVersion = developmentSnapshot.graphVersion || graphVersion;
  assert(
    performanceGraphVersion === graphVersion,
    `PerformanceBlueprint graphVersion mismatch: expected ${graphVersion}, received ${performanceGraphVersion}`
  );
  assert(
    snapshotGraphVersion === graphVersion,
    `DevelopmentSnapshot graphVersion mismatch: expected ${graphVersion}, received ${snapshotGraphVersion}`
  );
  return graphVersion;
}

function validateExperienceDependencies({ performanceBlueprint, developmentSnapshot, knowledgeGraphService }) {
  const validatedPerformanceBlueprint = validatePerformanceBlueprint(performanceBlueprint, knowledgeGraphService);
  const validatedDevelopmentSnapshot = validateDevelopmentSnapshot(developmentSnapshot, knowledgeGraphService);
  assert(
    validatedPerformanceBlueprint.childId === validatedDevelopmentSnapshot.childId,
    `PerformanceBlueprint and DevelopmentSnapshot childId mismatch: ${validatedPerformanceBlueprint.childId} vs ${validatedDevelopmentSnapshot.childId}`
  );
  const graphVersion = validateGraphVersionCompatibility(
    validatedPerformanceBlueprint,
    validatedDevelopmentSnapshot,
    knowledgeGraphService
  );
  return {
    performanceBlueprint: validatedPerformanceBlueprint,
    developmentSnapshot: validatedDevelopmentSnapshot,
    graphVersion,
  };
}

function validateSessionState(state) {
  assertPlainObject(state, "sessionState");
  assertNonEmptyString(state.sessionId, "sessionState.sessionId");
  assert(
    Object.values(SESSION_STATES).includes(state.state),
    `sessionState.state is invalid: ${state.state}`
  );
  assertIsoDateString(state.lastUpdatedAt, "sessionState.lastUpdatedAt");
}

function validateRuntimeEvent(event) {
  assertPlainObject(event, "runtimeEvent");
  assertNonEmptyString(event.eventId, "runtimeEvent.eventId");
  assertNonEmptyString(event.sessionId, "runtimeEvent.sessionId");
  assertIsoDateString(event.timestamp, "runtimeEvent.timestamp");
  assert(
    Object.values(RUNTIME_EVENT_TYPES).includes(event.eventType),
    `runtimeEvent.eventType is invalid: ${event.eventType}`
  );
  assertNonEmptyString(event.source, "runtimeEvent.source");
  assertPlainObject(event.payload || {}, "runtimeEvent.payload");
  assertNonEmptyString(event.severity, "runtimeEvent.severity");
  const requiredPayloadFields = {
    [RUNTIME_EVENT_TYPES.LEARNER_RESPONSE]: ["response"],
    [RUNTIME_EVENT_TYPES.NO_RESPONSE]: ["sceneId"],
    [RUNTIME_EVENT_TYPES.CAREGIVER_PAUSE]: ["reason"],
    [RUNTIME_EVENT_TYPES.CAREGIVER_RESUME]: ["reason"],
    [RUNTIME_EVENT_TYPES.TIMEOUT]: ["timeoutSeconds"],
    [RUNTIME_EVENT_TYPES.INTERRUPTION]: ["reason"],
    [RUNTIME_EVENT_TYPES.SESSION_RESUME]: ["reason"],
    [RUNTIME_EVENT_TYPES.LESSON_COMPLETE]: ["completionStatus"],
    [RUNTIME_EVENT_TYPES.PROVIDER_FAILURE]: ["reason"],
    [RUNTIME_EVENT_TYPES.MEDIA_COMPLETE]: ["sceneId"],
    [RUNTIME_EVENT_TYPES.FRUSTRATION_SIGNAL]: ["indicator"],
    [RUNTIME_EVENT_TYPES.ENGAGEMENT_SIGNAL]: ["level"],
  };
  for (const field of requiredPayloadFields[event.eventType] || []) {
    const value = event.payload[field];
    assert(
      value != null && !(typeof value === "string" && value.trim().length === 0),
      `runtimeEvent.payload.${field} is required for ${event.eventType}`
    );
  }
  return clone(event);
}

function validateRuntimeDecision(decision) {
  assertPlainObject(decision, "runtimeDecision");
  assertNonEmptyString(decision.decisionId, "runtimeDecision.decisionId");
  assertNonEmptyString(decision.sessionId, "runtimeDecision.sessionId");
  assertIsoDateString(decision.timestamp, "runtimeDecision.timestamp");
  assert(
    Object.values(RUNTIME_DECISION_TYPES).includes(decision.decisionType),
    `runtimeDecision.decisionType is invalid: ${decision.decisionType}`
  );
  assertArray(decision.reason, "runtimeDecision.reason");
  assertArray(decision.sourceEvents, "runtimeDecision.sourceEvents");
  assertBoundedNumber(decision.confidence, "runtimeDecision.confidence");
  return clone(decision);
}

function validateSessionOutcome(outcome, knowledgeGraphService) {
  assertPlainObject(outcome, "sessionOutcome");
  assert(outcome.contractName === SESSION_OUTCOME_CONTRACT_NAME, `sessionOutcome.contractName must be ${SESSION_OUTCOME_CONTRACT_NAME}`);
  assert(outcome.contractVersion === SESSION_OUTCOME_CONTRACT_VERSION, `sessionOutcome.contractVersion must be ${SESSION_OUTCOME_CONTRACT_VERSION}`);
  assert(outcome.producer === EXPERIENCE_BRAIN_PRODUCER, `sessionOutcome.producer must be ${EXPERIENCE_BRAIN_PRODUCER}`);
  assertNonEmptyString(outcome.sessionOutcomeId, "sessionOutcome.sessionOutcomeId");
  assertNonEmptyString(outcome.sessionId, "sessionOutcome.sessionId");
  assertNonEmptyString(outcome.childId, "sessionOutcome.childId");
  assertNonEmptyString(outcome.performanceBlueprintId, "sessionOutcome.performanceBlueprintId");
  assertIsoDateString(outcome.startedAt, "sessionOutcome.startedAt");
  assertIsoDateString(outcome.completedAt, "sessionOutcome.completedAt");
  assertIsoDateString(outcome.producedAt, "sessionOutcome.producedAt");
  assertNonEmptyString(outcome.completionStatus, "sessionOutcome.completionStatus");
  assertArray(outcome.assessmentEvidence, "sessionOutcome.assessmentEvidence");
  assertPlainObject(outcome.engagementSummary, "sessionOutcome.engagementSummary");
  assertPlainObject(outcome.frustrationSummary, "sessionOutcome.frustrationSummary");
  assertArray(outcome.caregiverInterventions, "sessionOutcome.caregiverInterventions");
  assertArray(outcome.runtimeEvents, "sessionOutcome.runtimeEvents");
  assertArray(outcome.runtimeDecisions, "sessionOutcome.runtimeDecisions");
  assertArray(outcome.reinforcementDelivered, "sessionOutcome.reinforcementDelivered");
  assertPlainObject(outcome.explanation, "sessionOutcome.explanation");
  assertPlainObject(outcome.lessonOutcomeSummary, "sessionOutcome.lessonOutcomeSummary");
  assertPlainObject(outcome.engagement, "sessionOutcome.engagement");
  assertPlainObject(outcome.timing, "sessionOutcome.timing");
  assertIsoDateString(outcome.timing.startedAt, "sessionOutcome.timing.startedAt");
  assertIsoDateString(outcome.timing.endedAt, "sessionOutcome.timing.endedAt");
  assert(
    typeof outcome.timing.durationSeconds === "number" && outcome.timing.durationSeconds >= 0,
    "sessionOutcome.timing.durationSeconds must be a non-negative number"
  );
  outcome.assessmentEvidence.forEach((entry, index) => {
    assertPlainObject(entry, `sessionOutcome.assessmentEvidence[${index}]`);
    assertNonEmptyString(entry.skillId, `sessionOutcome.assessmentEvidence[${index}].skillId`);
    knowledgeGraphService.resolveCanonicalId(entry.skillId);
    assertNonEmptyString(entry.assessmentType, `sessionOutcome.assessmentEvidence[${index}].assessmentType`);
    assertNonEmptyString(entry.result, `sessionOutcome.assessmentEvidence[${index}].result`);
  });
  const contaminationHits = [];
  scanForForbiddenTerms(outcome, contaminationHits);
  assert(contaminationHits.length === 0, `SessionOutcome contains provider-specific contamination: ${contaminationHits.join(", ")}`);
  return clone(outcome);
}

function validateEngagementLevel(level) {
  assert(Object.values(ENGAGEMENT_LEVELS).includes(level), `engagement level is invalid: ${level}`);
}

function validateFrustrationLevel(level) {
  assert(Object.values(FRUSTRATION_LEVELS).includes(level), `frustration level is invalid: ${level}`);
}

function validateCaregiverAction(action) {
  assert(Object.values(CAREGIVER_ACTIONS).includes(action), `caregiver action is invalid: ${action}`);
}

module.exports = {
  clone,
  assert,
  isPlainObject,
  assertPlainObject,
  assertArray,
  assertNonEmptyString,
  assertIsoDateString,
  assertBoundedNumber,
  scanForForbiddenTerms,
  validateExperienceBrainOptions,
  validateExperienceDependencies,
  validateSessionState,
  validateRuntimeEvent,
  validateRuntimeDecision,
  validateSessionOutcome,
  validateEngagementLevel,
  validateFrustrationLevel,
  validateCaregiverAction,
};
