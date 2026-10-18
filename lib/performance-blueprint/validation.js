"use strict";

const {
  PERFORMANCE_BLUEPRINT_CONTRACT_NAME,
  PERFORMANCE_BLUEPRINT_CONTRACT_VERSION,
  PERFORMANCE_BLUEPRINT_PRODUCER,
  CAREGIVER_ROLES,
  FALLBACK_TRIGGERS,
  FALLBACK_ACTIONS,
  FORBIDDEN_PERFORMANCE_BLUEPRINT_TERMS,
} = require("./types");
const { validateDevelopmentSnapshot, clone } = require("../growth-brain/validation");
const { validateLessonBlueprint } = require("../lesson-brain/validation");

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

function scanForForbiddenTerms(value, hits) {
  if (typeof value === "string") {
    const lower = value.toLowerCase();
    for (const term of FORBIDDEN_PERFORMANCE_BLUEPRINT_TERMS) {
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

function validateGraphVersionCompatibility(lessonBlueprint, developmentSnapshot, knowledgeGraphService) {
  const graphVersion = knowledgeGraphService.getGraphVersion();
  const lessonGraphVersion = lessonBlueprint.graphVersion || graphVersion;
  const snapshotGraphVersion = developmentSnapshot.graphVersion || graphVersion;
  assert(
    lessonGraphVersion === graphVersion,
    `LessonBlueprint graphVersion mismatch: expected ${graphVersion}, received ${lessonGraphVersion}`
  );
  assert(
    snapshotGraphVersion === graphVersion,
    `DevelopmentSnapshot graphVersion mismatch: expected ${graphVersion}, received ${snapshotGraphVersion}`
  );
  return graphVersion;
}

function validatePerformanceBlueprintOptions(options = {}) {
  assertPlainObject(options, "options");
  if (options.caregiverContext != null) {
    assertPlainObject(options.caregiverContext, "options.caregiverContext");
  }
  if (options.sessionConstraints != null) {
    assertPlainObject(options.sessionConstraints, "options.sessionConstraints");
  }
  return clone(options);
}

function validatePerformanceDependencies({ lessonBlueprint, developmentSnapshot, knowledgeGraphService }) {
  const validatedLessonBlueprint = validateLessonBlueprint(lessonBlueprint, knowledgeGraphService);
  const validatedDevelopmentSnapshot = validateDevelopmentSnapshot(developmentSnapshot, knowledgeGraphService);
  assert(
    validatedLessonBlueprint.childId === validatedDevelopmentSnapshot.childId,
    `LessonBlueprint and DevelopmentSnapshot childId mismatch: ${validatedLessonBlueprint.childId} vs ${validatedDevelopmentSnapshot.childId}`
  );
  const graphVersion = validateGraphVersionCompatibility(
    validatedLessonBlueprint,
    validatedDevelopmentSnapshot,
    knowledgeGraphService
  );
  return {
    lessonBlueprint: validatedLessonBlueprint,
    developmentSnapshot: validatedDevelopmentSnapshot,
    graphVersion,
  };
}

function validateScenePerformance(scenePerformance) {
  assertPlainObject(scenePerformance, "scenePerformance");
  assertNonEmptyString(scenePerformance.sceneId, "scenePerformance.sceneId");
  assertNonEmptyString(scenePerformance.purpose, "scenePerformance.purpose");
  assertNonEmptyString(scenePerformance.educationalIntent, "scenePerformance.educationalIntent");
  assertPlainObject(scenePerformance.yimmaIntent, "scenePerformance.yimmaIntent");
  assertPlainObject(scenePerformance.caregiverIntent, "scenePerformance.caregiverIntent");
  assertPlainObject(scenePerformance.learnerExpectation, "scenePerformance.learnerExpectation");
  assertPlainObject(scenePerformance.timing, "scenePerformance.timing");
  assertPlainObject(scenePerformance.transition, "scenePerformance.transition");
  assertPlainObject(scenePerformance.assessment, "scenePerformance.assessment");
  assertArray(scenePerformance.yimmaBehaviorIds, "scenePerformance.yimmaBehaviorIds");
  assertArray(scenePerformance.caregiverBehavior, "scenePerformance.caregiverBehavior");
  assertArray(scenePerformance.learnerExpectation.expectedAction, "scenePerformance.learnerExpectation.expectedAction");
  if (scenePerformance.instructionalDemonstration != null) {
    assertPlainObject(scenePerformance.instructionalDemonstration, "scenePerformance.instructionalDemonstration");
    assert(
      ["phase_2_15_yimma_instructor_helper_v1", "phase_2_18a_yimma_led_teaching_episode_v1"].includes(scenePerformance.instructionalDemonstration.implementationVersion),
      "scenePerformance instructional demonstration version is unsupported"
    );
  }
  assertArray(scenePerformance.assessmentOpportunityIds, "scenePerformance.assessmentOpportunityIds");
}

function validateTimingPlan(timingPlan) {
  assertPlainObject(timingPlan, "timingPlan");
  assert(typeof timingPlan.totalEstimatedDurationSeconds === "number", "timingPlan.totalEstimatedDurationSeconds must be a number");
  assertArray(timingPlan.perSceneTiming, "timingPlan.perSceneTiming");
  assertPlainObject(timingPlan.pacingProfile, "timingPlan.pacingProfile");
}

function validateTransitionPlan(transitionPlan) {
  assertPlainObject(transitionPlan, "transitionPlan");
  assertArray(transitionPlan.transitions, "transitionPlan.transitions");
  for (const transition of transitionPlan.transitions) {
    assertPlainObject(transition, "transitionPlan transition");
    assertNonEmptyString(transition.sceneId, "transition.sceneId");
    assertNonEmptyString(transition.onSuccess, "transition.onSuccess");
    assertNonEmptyString(transition.onPartial, "transition.onPartial");
    assertNonEmptyString(transition.onNoResponse, "transition.onNoResponse");
    assertNonEmptyString(transition.onFrustration, "transition.onFrustration");
  }
}

function validateFallbackPaths(fallbackPaths) {
  assertArray(fallbackPaths, "fallbackPaths");
  let hasNoResponse = false;
  let hasFrustration = false;
  for (const path of fallbackPaths) {
    assertPlainObject(path, "fallbackPath");
    assertNonEmptyString(path.id, "fallbackPath.id");
    assertNonEmptyString(path.sceneId, "fallbackPath.sceneId");
    assert(Object.values(FALLBACK_TRIGGERS).includes(path.trigger), `fallbackPath.trigger is invalid: ${path.trigger}`);
    assert(Object.values(FALLBACK_ACTIONS).includes(path.fallbackAction), `fallbackPath.fallbackAction is invalid: ${path.fallbackAction}`);
    assertNonEmptyString(path.rationale, "fallbackPath.rationale");
    if (path.trigger === FALLBACK_TRIGGERS.NO_RESPONSE) {
      hasNoResponse = true;
    }
    if (path.trigger === FALLBACK_TRIGGERS.FRUSTRATION) {
      hasFrustration = true;
    }
  }
  assert(hasNoResponse, "fallbackPaths must include a no_response path");
  assert(hasFrustration, "fallbackPaths must include a frustration path");
}

function validateAssessmentMoments(assessmentMoments, sceneIds) {
  assertArray(assessmentMoments, "assessmentMoments");
  for (const moment of assessmentMoments) {
    assertPlainObject(moment, "assessmentMoment");
    assertNonEmptyString(moment.id, "assessmentMoment.id");
    assertNonEmptyString(moment.sceneId, "assessmentMoment.sceneId");
    assert(sceneIds.has(moment.sceneId), `assessmentMoment.sceneId must map to a scene: ${moment.sceneId}`);
    assertArray(moment.recordableOutcomes, "assessmentMoment.recordableOutcomes");
  }
}

function validateExplanation(explanation) {
  assertPlainObject(explanation, "explanation");
  assertNonEmptyString(explanation.summary, "explanation.summary");
  assertArray(explanation.sceneReasons, "explanation.sceneReasons");
  assertPlainObject(explanation.sourceReferences, "explanation.sourceReferences");
}

function validatePerformanceBlueprint(blueprint, knowledgeGraphService) {
  assertPlainObject(blueprint, "performanceBlueprint");
  assert(
    blueprint.contractName === PERFORMANCE_BLUEPRINT_CONTRACT_NAME,
    `PerformanceBlueprint.contractName must be ${PERFORMANCE_BLUEPRINT_CONTRACT_NAME}`
  );
  assert(
    blueprint.contractVersion === PERFORMANCE_BLUEPRINT_CONTRACT_VERSION,
    `PerformanceBlueprint.contractVersion must be ${PERFORMANCE_BLUEPRINT_CONTRACT_VERSION}`
  );
  assert(
    blueprint.producer === PERFORMANCE_BLUEPRINT_PRODUCER,
    `PerformanceBlueprint.producer must be ${PERFORMANCE_BLUEPRINT_PRODUCER}`
  );
  assertNonEmptyString(blueprint.performanceBlueprintId, "performanceBlueprint.performanceBlueprintId");
  assertNonEmptyString(blueprint.performanceId, "performanceBlueprint.performanceId");
  assertNonEmptyString(blueprint.lessonBlueprintId, "performanceBlueprint.lessonBlueprintId");
  assertNonEmptyString(blueprint.lessonId, "performanceBlueprint.lessonId");
  assertNonEmptyString(blueprint.childId, "performanceBlueprint.childId");
  assertNonEmptyString(blueprint.graphVersion, "performanceBlueprint.graphVersion");
  assertIsoDateString(blueprint.generatedAt, "performanceBlueprint.generatedAt");
  assertIsoDateString(blueprint.producedAt, "performanceBlueprint.producedAt");
  assertArray(blueprint.sceneOrder, "performanceBlueprint.sceneOrder");
  assertArray(blueprint.scenePerformances, "performanceBlueprint.scenePerformances");
  assert(blueprint.scenePerformances.length > 0, "performanceBlueprint.scenePerformances must not be empty");
  blueprint.scenePerformances.forEach(validateScenePerformance);
  validateTimingPlan(blueprint.timingPlan);
  validateTransitionPlan(blueprint.transitionPlan);
  validateFallbackPaths(blueprint.fallbackPaths);
  const sceneIds = new Set(blueprint.scenePerformances.map((entry) => entry.sceneId));
  validateAssessmentMoments(blueprint.assessmentMoments, sceneIds);
  validateExplanation(blueprint.explanation);
  assertArray(blueprint.caregiverRoles, "performanceBlueprint.caregiverRoles");
  assertArray(blueprint.learnerExpectations, "performanceBlueprint.learnerExpectations");

  for (const caregiverRole of blueprint.caregiverRoles) {
    assertPlainObject(caregiverRole, "caregiverRole");
    assert(Object.values(CAREGIVER_ROLES).includes(caregiverRole.role), `caregiverRole.role is invalid: ${caregiverRole.role}`);
  }

  const contaminationHits = [];
  scanForForbiddenTerms(blueprint, contaminationHits);
  assert(
    contaminationHits.length === 0,
    `PerformanceBlueprint contains provider-specific contamination: ${contaminationHits.join(", ")}`
  );

  return clone(blueprint);
}

module.exports = {
  clone,
  assert,
  isPlainObject,
  assertPlainObject,
  assertArray,
  assertNonEmptyString,
  assertIsoDateString,
  scanForForbiddenTerms,
  validatePerformanceBlueprintOptions,
  validatePerformanceDependencies,
  validatePerformanceBlueprint,
};
