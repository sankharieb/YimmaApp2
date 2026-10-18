"use strict";

const {
  DIRECTOR_BRAIN_CONTRACT_NAME,
  DIRECTOR_BRAIN_CONTRACT_VERSION,
  DIRECTOR_BRAIN_PRODUCER,
  FORBIDDEN_DIRECTOR_TERMS,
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

function assertNumber(value, label, min = null) {
  assert(typeof value === "number" && Number.isFinite(value), `${label} must be a finite number`);
  if (min != null) {
    assert(value >= min, `${label} must be at least ${min}`);
  }
}

function scanForForbiddenTerms(value, hits) {
  if (typeof value === "string") {
    const lower = value.toLowerCase();
    for (const term of FORBIDDEN_DIRECTOR_TERMS) {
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
    for (const [key, entry] of Object.entries(value)) {
      const lowerKey = key.toLowerCase();
      assert(!lowerKey.includes("render"), `Director Brain output must not include rendering fields: ${key}`);
      assert(!lowerKey.includes("provider"), `Director Brain output must not include provider fields: ${key}`);
      scanForForbiddenTerms(entry, hits);
    }
  }
}

function validateDirectorBrainOptions(options = {}) {
  assertPlainObject(options, "options");
  if (options.runtimeContext != null) {
    assertPlainObject(options.runtimeContext, "options.runtimeContext");
  }
  if (options.caregiverContext != null) {
    assertPlainObject(options.caregiverContext, "options.caregiverContext");
  }
  return clone(options);
}

function validateRuntimeContext(runtimeContext) {
  if (runtimeContext == null) {
    return null;
  }
  assertPlainObject(runtimeContext, "runtimeContext");
  const normalized = clone(runtimeContext);
  if (normalized.retryCount != null) {
    assertNumber(normalized.retryCount, "runtimeContext.retryCount", 0);
  }
  if (normalized.recentRuntimeEvents != null) {
    assertArray(normalized.recentRuntimeEvents, "runtimeContext.recentRuntimeEvents");
  }
  return normalized;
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

function validateDirectorDependencies({ performanceBlueprint, developmentSnapshot, knowledgeGraphService, runtimeContext }) {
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
    runtimeContext: validateRuntimeContext(runtimeContext),
    graphVersion,
  };
}

function validateCameraPlan(plan) {
  assertPlainObject(plan, "cameraPlan");
  assertNonEmptyString(plan.cameraPlanId, "cameraPlan.cameraPlanId");
  assertNonEmptyString(plan.sceneId, "cameraPlan.sceneId");
  assertNonEmptyString(plan.framing, "cameraPlan.framing");
  assertNonEmptyString(plan.shotSize, "cameraPlan.shotSize");
  assertNonEmptyString(plan.cameraAngle, "cameraPlan.cameraAngle");
  assertNonEmptyString(plan.focusDistance, "cameraPlan.focusDistance");
  assertNonEmptyString(plan.movement, "cameraPlan.movement");
  assertArray(plan.reason, "cameraPlan.reason");
}

function validateCompositionPlan(plan) {
  assertPlainObject(plan, "compositionPlan");
  assertNonEmptyString(plan.compositionPlanId, "compositionPlan.compositionPlanId");
  assertNonEmptyString(plan.sceneId, "compositionPlan.sceneId");
  assertNonEmptyString(plan.primaryFocus, "compositionPlan.primaryFocus");
  assertArray(plan.secondaryFocus, "compositionPlan.secondaryFocus");
  assertArray(plan.visualHierarchy, "compositionPlan.visualHierarchy");
  assertNonEmptyString(plan.backgroundComplexity, "compositionPlan.backgroundComplexity");
  assertArray(plan.objectEmphasis, "compositionPlan.objectEmphasis");
  assertNonEmptyString(plan.yimmaPlacement, "compositionPlan.yimmaPlacement");
  assertNonEmptyString(plan.negativeSpace, "compositionPlan.negativeSpace");
  assertArray(plan.reason, "compositionPlan.reason");
  if (plan.instructionalDemonstration != null) {
    assertPlainObject(plan.instructionalDemonstration, "compositionPlan.instructionalDemonstration");
    assert(
      ["phase_2_15_yimma_instructor_helper_v1", "phase_2_18a_yimma_led_teaching_episode_v1"].includes(plan.instructionalDemonstration.implementationVersion),
      "compositionPlan instructional demonstration version is unsupported"
    );
    assert(
      ["hairbrush", "helper_hair", "mirror", "yimma_head"].includes(plan.instructionalDemonstration.demonstrationTarget),
      "compositionPlan demonstration target is invalid"
    );
    assert(
      plan.instructionalDemonstration.demonstrationRegion == null ||
        ["front", "left_side", "right_side", "yimma_head"].includes(plan.instructionalDemonstration.demonstrationRegion),
      "compositionPlan demonstration region is invalid"
    );
  }
}

function validateAttentionGuidance(plan) {
  assertPlainObject(plan, "attentionGuidance");
  assertNonEmptyString(plan.attentionGuidancePlanId, "attentionGuidance.attentionGuidancePlanId");
  assertNonEmptyString(plan.sceneId, "attentionGuidance.sceneId");
  assertNonEmptyString(plan.attentionTarget, "attentionGuidance.attentionTarget");
  assertArray(plan.guidanceMethod, "attentionGuidance.guidanceMethod");
  assertArray(plan.objectEmphasis, "attentionGuidance.objectEmphasis");
  assertNumber(plan.pauseBeforeResponse, "attentionGuidance.pauseBeforeResponse", 0);
  assertNonEmptyString(plan.motionPriority, "attentionGuidance.motionPriority");
  assertArray(plan.reason, "attentionGuidance.reason");
}

function validatePacingPlan(plan) {
  assertPlainObject(plan, "pacingPlan");
  assertNonEmptyString(plan.pacingPlanId, "pacingPlan.pacingPlanId");
  assertNonEmptyString(plan.sceneId, "pacingPlan.sceneId");
  assertNonEmptyString(plan.tempo, "pacingPlan.tempo");
  assertNumber(plan.pauseDuration, "pacingPlan.pauseDuration", 0);
  assertNonEmptyString(plan.transitionSpeed, "pacingPlan.transitionSpeed");
  assertNumber(plan.emphasisDuration, "pacingPlan.emphasisDuration", 0);
  assertNonEmptyString(plan.motionIntensity, "pacingPlan.motionIntensity");
  assertArray(plan.reason, "pacingPlan.reason");
}

function validateSensorySafetyPlan(plan) {
  assertPlainObject(plan, "sensorySafetyPlan");
  assertNonEmptyString(plan.sensorySafetyPlanId, "sensorySafetyPlan.sensorySafetyPlanId");
  assertNonEmptyString(plan.sceneId, "sensorySafetyPlan.sceneId");
  assertNonEmptyString(plan.contrastLevel, "sensorySafetyPlan.contrastLevel");
  assertNonEmptyString(plan.motionDensity, "sensorySafetyPlan.motionDensity");
  assertNonEmptyString(plan.backgroundComplexity, "sensorySafetyPlan.backgroundComplexity");
  assertNonEmptyString(plan.cameraMotionLimit, "sensorySafetyPlan.cameraMotionLimit");
  assertNonEmptyString(plan.transitionIntensity, "sensorySafetyPlan.transitionIntensity");
  assertNumber(plan.simultaneousStimuliLimit, "sensorySafetyPlan.simultaneousStimuliLimit", 1);
  assertArray(plan.reason, "sensorySafetyPlan.reason");
}

function validateContinuityPlan(plan) {
  assertPlainObject(plan, "continuityPlan");
  assertArray(plan.environmentContinuity, "continuityPlan.environmentContinuity");
  assertArray(plan.objectContinuity, "continuityPlan.objectContinuity");
  assertArray(plan.yimmaScreenPositionContinuity, "continuityPlan.yimmaScreenPositionContinuity");
  assertArray(plan.cameraContinuity, "continuityPlan.cameraContinuity");
  assertArray(plan.lessonFlowContinuity, "continuityPlan.lessonFlowContinuity");
  assertArray(plan.reason, "continuityPlan.reason");
}

function validateDirectionBlueprint(blueprint, knowledgeGraphService) {
  assertPlainObject(blueprint, "directionBlueprint");
  assert(
    blueprint.contractName === DIRECTOR_BRAIN_CONTRACT_NAME,
    `DirectionBlueprint.contractName must be ${DIRECTOR_BRAIN_CONTRACT_NAME}`
  );
  assert(
    blueprint.contractVersion === DIRECTOR_BRAIN_CONTRACT_VERSION,
    `DirectionBlueprint.contractVersion must be ${DIRECTOR_BRAIN_CONTRACT_VERSION}`
  );
  assert(
    blueprint.producer === DIRECTOR_BRAIN_PRODUCER,
    `DirectionBlueprint.producer must be ${DIRECTOR_BRAIN_PRODUCER}`
  );
  assertNonEmptyString(blueprint.directionBlueprintId, "directionBlueprint.directionBlueprintId");
  assertNonEmptyString(blueprint.performanceBlueprintId, "directionBlueprint.performanceBlueprintId");
  assertNonEmptyString(blueprint.childId, "directionBlueprint.childId");
  assertNonEmptyString(blueprint.graphVersion, "directionBlueprint.graphVersion");
  assertIsoDateString(blueprint.generatedAt, "directionBlueprint.generatedAt");
  assertIsoDateString(blueprint.producedAt, "directionBlueprint.producedAt");
  assertArray(blueprint.sceneDirections, "directionBlueprint.sceneDirections");
  assertArray(blueprint.cameraPlans, "directionBlueprint.cameraPlans");
  assertArray(blueprint.compositionPlans, "directionBlueprint.compositionPlans");
  assertArray(blueprint.attentionGuidance, "directionBlueprint.attentionGuidance");
  assertArray(blueprint.pacingPlans, "directionBlueprint.pacingPlans");
  assertArray(blueprint.sensorySafetyPlans, "directionBlueprint.sensorySafetyPlans");
  validateContinuityPlan(blueprint.continuityPlan);
  assertPlainObject(blueprint.explanation, "directionBlueprint.explanation");
  assertArray(blueprint.explanation.sceneReasons, "directionBlueprint.explanation.sceneReasons");
  assertPlainObject(blueprint.explanation.sourceReferences, "directionBlueprint.explanation.sourceReferences");

  const sceneIds = new Set();
  for (const sceneDirection of blueprint.sceneDirections) {
    assertPlainObject(sceneDirection, "sceneDirection");
    assertNonEmptyString(sceneDirection.sceneId, "sceneDirection.sceneId");
    assertNumber(sceneDirection.order, "sceneDirection.order", 1);
    assertNonEmptyString(sceneDirection.educationalIntent, "sceneDirection.educationalIntent");
    assertNonEmptyString(sceneDirection.cinematicIntent, "sceneDirection.cinematicIntent");
    assertNonEmptyString(sceneDirection.cameraPlanId, "sceneDirection.cameraPlanId");
    assertNonEmptyString(sceneDirection.compositionPlanId, "sceneDirection.compositionPlanId");
    assertNonEmptyString(sceneDirection.attentionGuidancePlanId, "sceneDirection.attentionGuidancePlanId");
    assertNonEmptyString(sceneDirection.pacingPlanId, "sceneDirection.pacingPlanId");
    assertNonEmptyString(sceneDirection.sensorySafetyPlanId, "sceneDirection.sensorySafetyPlanId");
    assertNonEmptyString(sceneDirection.emphasisTarget, "sceneDirection.emphasisTarget");
    sceneIds.add(sceneDirection.sceneId);
  }

  assert(sceneIds.size > 0, "DirectionBlueprint must include at least one sceneDirection");
  blueprint.cameraPlans.forEach(validateCameraPlan);
  blueprint.compositionPlans.forEach(validateCompositionPlan);
  blueprint.attentionGuidance.forEach(validateAttentionGuidance);
  blueprint.pacingPlans.forEach(validatePacingPlan);
  blueprint.sensorySafetyPlans.forEach(validateSensorySafetyPlan);

  const plansByScene = {
    camera: new Set(blueprint.cameraPlans.map((entry) => entry.sceneId)),
    composition: new Set(blueprint.compositionPlans.map((entry) => entry.sceneId)),
    attention: new Set(blueprint.attentionGuidance.map((entry) => entry.sceneId)),
    pacing: new Set(blueprint.pacingPlans.map((entry) => entry.sceneId)),
    sensory: new Set(blueprint.sensorySafetyPlans.map((entry) => entry.sceneId)),
  };

  for (const sceneId of sceneIds) {
    assert(plansByScene.camera.has(sceneId), `Every scene must have a CameraPlan: ${sceneId}`);
    assert(plansByScene.composition.has(sceneId), `Every scene must have a CompositionPlan: ${sceneId}`);
    assert(plansByScene.attention.has(sceneId), `Every scene must have AttentionGuidance: ${sceneId}`);
    assert(plansByScene.pacing.has(sceneId), `Every scene must have a PacingPlan: ${sceneId}`);
    assert(plansByScene.sensory.has(sceneId), `Every scene must have a SensorySafetyPlan: ${sceneId}`);
  }

  const contaminationHits = [];
  scanForForbiddenTerms(blueprint, contaminationHits);
  assert(
    contaminationHits.length === 0,
    `DirectionBlueprint contains provider-specific contamination: ${contaminationHits.join(", ")}`
  );

  if (Array.isArray(blueprint.explanation.sourceReferences.knowledgeGraphNodeIds)) {
    for (const nodeId of blueprint.explanation.sourceReferences.knowledgeGraphNodeIds) {
      if (nodeId) {
        knowledgeGraphService.resolveCanonicalId(nodeId);
      }
    }
  }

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
  assertNumber,
  scanForForbiddenTerms,
  validateDirectorBrainOptions,
  validateRuntimeContext,
  validateDirectorDependencies,
  validateDirectionBlueprint,
};
