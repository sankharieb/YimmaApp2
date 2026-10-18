"use strict";

const {
  CHARACTER_PERFORMANCE_CONTRACT_NAME,
  CHARACTER_PERFORMANCE_CONTRACT_VERSION,
  CHARACTER_BRAIN_PRODUCER,
  FORBIDDEN_CHARACTER_TERMS,
} = require("./types");
const { validateDevelopmentSnapshot, clone } = require("../growth-brain/validation");
const { validateDirectionBlueprint } = require("../director-brain/validation");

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
    for (const term of FORBIDDEN_CHARACTER_TERMS) {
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
      assert(!lowerKey.includes("render"), `Character Brain output must not include rendering fields: ${key}`);
      assert(!lowerKey.includes("provider"), `Character Brain output must not include provider fields: ${key}`);
      assert(!lowerKey.includes("prompt"), `Character Brain output must not include prompt fields: ${key}`);
      assert(!lowerKey.includes("asset"), `Character Brain output must not include asset path fields: ${key}`);
      scanForForbiddenTerms(entry, hits);
    }
  }
}

function validateCharacterBrainOptions(options = {}) {
  assertPlainObject(options, "options");
  if (options.runtimeContext != null) {
    assertPlainObject(options.runtimeContext, "options.runtimeContext");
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
  return normalized;
}

function validateGraphVersionCompatibility(directionBlueprint, developmentSnapshot, knowledgeGraphService) {
  const graphVersion = knowledgeGraphService.getGraphVersion();
  const directionGraphVersion = directionBlueprint.graphVersion || graphVersion;
  const snapshotGraphVersion = developmentSnapshot.graphVersion || graphVersion;
  assert(
    directionGraphVersion === graphVersion,
    `DirectionBlueprint graphVersion mismatch: expected ${graphVersion}, received ${directionGraphVersion}`
  );
  assert(
    snapshotGraphVersion === graphVersion,
    `DevelopmentSnapshot graphVersion mismatch: expected ${graphVersion}, received ${snapshotGraphVersion}`
  );
  return graphVersion;
}

function validateCharacterDependencies({
  directionBlueprint,
  developmentSnapshot,
  knowledgeGraphService,
  runtimeContext,
}) {
  const validatedDirectionBlueprint = validateDirectionBlueprint(directionBlueprint, knowledgeGraphService);
  const validatedDevelopmentSnapshot = validateDevelopmentSnapshot(developmentSnapshot, knowledgeGraphService);
  assert(
    validatedDirectionBlueprint.childId === validatedDevelopmentSnapshot.childId,
    `DirectionBlueprint and DevelopmentSnapshot childId mismatch: ${validatedDirectionBlueprint.childId} vs ${validatedDevelopmentSnapshot.childId}`
  );
  const graphVersion = validateGraphVersionCompatibility(
    validatedDirectionBlueprint,
    validatedDevelopmentSnapshot,
    knowledgeGraphService
  );
  return {
    directionBlueprint: validatedDirectionBlueprint,
    developmentSnapshot: validatedDevelopmentSnapshot,
    runtimeContext: validateRuntimeContext(runtimeContext),
    graphVersion,
  };
}

function validateCharacterConsistency(characterPerformance, characterBibleLoader) {
  assertPlainObject(characterPerformance, "characterPerformance");
  const bible = characterBibleLoader.getCharacterBible();
  const gestureIds = new Set(bible.gestureDefinitions.map((entry) => entry.gestureId));
  const expressionIds = new Set(bible.expressionDefinitions.map((entry) => entry.expressionId));
  const poseIds = new Set(bible.poseDefinitions.map((entry) => entry.poseId));
  const emotionIds = new Set(bible.emotionalStates.map((entry) => entry.id));

  const flags = [];

  for (const plan of characterPerformance.expressionPlan || []) {
    if (!expressionIds.has(plan.expressionId)) {
      flags.push(`unknown_expression:${plan.expressionId}`);
    }
    if (!["low", "medium", "high"].includes(plan.intensity)) {
      flags.push(`invalid_expression_intensity:${plan.expressionId}`);
    }
  }

  for (const plan of characterPerformance.gesturePlan || []) {
    if (!gestureIds.has(plan.gestureId)) {
      flags.push(`unknown_gesture:${plan.gestureId}`);
    }
    if (!["low", "medium"].includes(plan.intensity)) {
      flags.push(`invalid_gesture_intensity:${plan.gestureId}`);
    }
  }

  for (const plan of characterPerformance.posePlan || []) {
    if (!poseIds.has(plan.poseId)) {
      flags.push(`unknown_pose:${plan.poseId}`);
    }
  }

  for (const plan of characterPerformance.emotionalPerformance || []) {
    if (!emotionIds.has(plan.startingEmotion)) {
      flags.push(`unknown_starting_emotion:${plan.startingEmotion}`);
    }
    if (!emotionIds.has(plan.targetEmotion)) {
      flags.push(`unknown_target_emotion:${plan.targetEmotion}`);
    }
    if (!["low", "medium"].includes(plan.intensity)) {
      flags.push(`invalid_emotion_intensity:${plan.sceneId}`);
    }
  }

  return {
    valid: flags.length === 0,
    flags,
    characterBibleVersion: bible.characterBibleVersion,
    canonicalIdentifier: bible.characterIdentity.canonicalIdentifier,
  };
}

function validateCharacterPerformance(characterPerformance, knowledgeGraphService, characterBibleLoader) {
  assertPlainObject(characterPerformance, "characterPerformance");
  assert(
    characterPerformance.contractName === CHARACTER_PERFORMANCE_CONTRACT_NAME,
    `CharacterPerformance.contractName must be ${CHARACTER_PERFORMANCE_CONTRACT_NAME}`
  );
  assert(
    characterPerformance.contractVersion === CHARACTER_PERFORMANCE_CONTRACT_VERSION,
    `CharacterPerformance.contractVersion must be ${CHARACTER_PERFORMANCE_CONTRACT_VERSION}`
  );
  assert(
    characterPerformance.producer === CHARACTER_BRAIN_PRODUCER,
    `CharacterPerformance.producer must be ${CHARACTER_BRAIN_PRODUCER}`
  );
  assertNonEmptyString(characterPerformance.characterPerformanceId, "characterPerformance.characterPerformanceId");
  assertNonEmptyString(characterPerformance.directionBlueprintId, "characterPerformance.directionBlueprintId");
  assertNonEmptyString(characterPerformance.lessonId, "characterPerformance.lessonId");
  assertNonEmptyString(characterPerformance.performanceId, "characterPerformance.performanceId");
  assertNonEmptyString(characterPerformance.childId, "characterPerformance.childId");
  assertNonEmptyString(characterPerformance.targetSkillId, "characterPerformance.targetSkillId");
  knowledgeGraphService.getSkill(characterPerformance.targetSkillId);
  assertNonEmptyString(characterPerformance.characterId, "characterPerformance.characterId");
  assertNonEmptyString(characterPerformance.characterBibleVersion, "characterPerformance.characterBibleVersion");
  assertIsoDateString(characterPerformance.generatedAt, "characterPerformance.generatedAt");
  assertIsoDateString(characterPerformance.producedAt, "characterPerformance.producedAt");
  assertArray(characterPerformance.scenePerformances, "characterPerformance.scenePerformances");
  assertArray(characterPerformance.expressionPlan, "characterPerformance.expressionPlan");
  assertArray(characterPerformance.gesturePlan, "characterPerformance.gesturePlan");
  assertArray(characterPerformance.posePlan, "characterPerformance.posePlan");
  assertArray(characterPerformance.gazePlan, "characterPerformance.gazePlan");
  assertArray(characterPerformance.speechBehavior, "characterPerformance.speechBehavior");
  assertArray(characterPerformance.emotionalPerformance, "characterPerformance.emotionalPerformance");
  assertArray(characterPerformance.accessibilityAdjustments, "characterPerformance.accessibilityAdjustments");
  assertPlainObject(characterPerformance.consistencyValidation, "characterPerformance.consistencyValidation");
  assertPlainObject(characterPerformance.explanation, "characterPerformance.explanation");
  assertArray(characterPerformance.explanation.sceneReasons, "characterPerformance.explanation.sceneReasons");
  assertPlainObject(characterPerformance.explanation.sourceReferences, "characterPerformance.explanation.sourceReferences");

  for (const scenePerformance of characterPerformance.scenePerformances) {
    assertPlainObject(scenePerformance, "characterPerformance.scenePerformance");
    assertNonEmptyString(scenePerformance.sceneId, "characterPerformance.scenePerformance.sceneId");
    assertNonEmptyString(scenePerformance.poseId, "characterPerformance.scenePerformance.poseId");
    assertNonEmptyString(scenePerformance.expressionId, "characterPerformance.scenePerformance.expressionId");
    assertNonEmptyString(scenePerformance.emotionId, "characterPerformance.scenePerformance.emotionId");
    assertArray(scenePerformance.gestureIds, "characterPerformance.scenePerformance.gestureIds");
    assert(scenePerformance.gazeTarget == null || typeof scenePerformance.gazeTarget === "string", "characterPerformance.scenePerformance.gazeTarget must be null or string");
    assert(scenePerformance.speechIntent == null || typeof scenePerformance.speechIntent === "string", "characterPerformance.scenePerformance.speechIntent must be null or string");
    assertPlainObject(scenePerformance.timing, "characterPerformance.scenePerformance.timing");
    assertNumber(scenePerformance.timing.startMs, "characterPerformance.scenePerformance.timing.startMs", 0);
    assertNumber(scenePerformance.timing.durationMs, "characterPerformance.scenePerformance.timing.durationMs", 0);
    assertArray(scenePerformance.animationCues, "characterPerformance.scenePerformance.animationCues");
  }

  const contaminationHits = [];
  scanForForbiddenTerms(characterPerformance, contaminationHits);
  assert(
    contaminationHits.length === 0,
    `CharacterPerformance contains provider-specific contamination: ${contaminationHits.join(", ")}`
  );

  const consistency = validateCharacterConsistency(characterPerformance, characterBibleLoader);
  assert(consistency.valid, `CharacterPerformance violates Character Bible invariants: ${consistency.flags.join(", ")}`);

  if (Array.isArray(characterPerformance.explanation.sourceReferences.knowledgeGraphNodeIds)) {
    for (const nodeId of characterPerformance.explanation.sourceReferences.knowledgeGraphNodeIds) {
      if (nodeId) {
        knowledgeGraphService.resolveCanonicalId(nodeId);
      }
    }
  }

  return clone(characterPerformance);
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
  validateCharacterBrainOptions,
  validateRuntimeContext,
  validateCharacterDependencies,
  validateCharacterConsistency,
  validateCharacterPerformance,
};
