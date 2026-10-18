"use strict";

const {
  LESSON_PRODUCTION_CONTRACT_TYPE,
  LESSON_PRODUCTION_CONTRACT_VERSION,
  LESSON_PRODUCTION_STATUS,
  SCENE_RENDER_PACKAGE_CONTRACT_TYPE,
  SCENE_RENDER_PACKAGE_CONTRACT_VERSION,
} = require("./lessonProductionTypes");

function assert(condition, message) {
  if (!condition) {
    throw new Error(message);
  }
}

function assertString(value, label) {
  assert(typeof value === "string" && value.trim().length > 0, `${label} must be a non-empty string`);
}

function validateSceneRenderPackage(sceneRenderPackage) {
  assert(sceneRenderPackage && typeof sceneRenderPackage === "object", "sceneRenderPackage is required");
  assert(
    sceneRenderPackage.contractType === SCENE_RENDER_PACKAGE_CONTRACT_TYPE,
    `sceneRenderPackage.contractType must be ${SCENE_RENDER_PACKAGE_CONTRACT_TYPE}`
  );
  assert(
    sceneRenderPackage.contractVersion === SCENE_RENDER_PACKAGE_CONTRACT_VERSION,
    `sceneRenderPackage.contractVersion must be ${SCENE_RENDER_PACKAGE_CONTRACT_VERSION}`
  );

  const requiredFields = [
    "sceneRenderPackageId",
    "lessonPackageId",
    "sceneId",
    "purpose",
    "educationalObjective",
  ];
  for (const field of requiredFields) {
    assertString(sceneRenderPackage[field], `sceneRenderPackage.${field}`);
  }

  assert(Number.isInteger(sceneRenderPackage.sceneIndex), "sceneRenderPackage.sceneIndex must be an integer");
  assert(sceneRenderPackage.environmentPlan && typeof sceneRenderPackage.environmentPlan === "object", "sceneRenderPackage.environmentPlan is required");
  assert(sceneRenderPackage.characterPlan && typeof sceneRenderPackage.characterPlan === "object", "sceneRenderPackage.characterPlan is required");
  assert(sceneRenderPackage.learnerPlan && typeof sceneRenderPackage.learnerPlan === "object", "sceneRenderPackage.learnerPlan is required");
  assert(sceneRenderPackage.objectPlan && typeof sceneRenderPackage.objectPlan === "object", "sceneRenderPackage.objectPlan is required");
  assert(sceneRenderPackage.cameraPlan && typeof sceneRenderPackage.cameraPlan === "object", "sceneRenderPackage.cameraPlan is required");
  assert(sceneRenderPackage.compositionPlan && typeof sceneRenderPackage.compositionPlan === "object", "sceneRenderPackage.compositionPlan is required");
  assert(sceneRenderPackage.lightingPlan && typeof sceneRenderPackage.lightingPlan === "object", "sceneRenderPackage.lightingPlan is required");
  assert(sceneRenderPackage.sensoryPlan && typeof sceneRenderPackage.sensoryPlan === "object", "sceneRenderPackage.sensoryPlan is required");
  assert(sceneRenderPackage.continuityRequirements && typeof sceneRenderPackage.continuityRequirements === "object", "sceneRenderPackage.continuityRequirements is required");
  assert(sceneRenderPackage.requiredAssets && typeof sceneRenderPackage.requiredAssets === "object", "sceneRenderPackage.requiredAssets is required");
  assert(Array.isArray(sceneRenderPackage.qualityRequirements), "sceneRenderPackage.qualityRequirements must be an array");
  assert(Array.isArray(sceneRenderPackage.fallbackRequirements), "sceneRenderPackage.fallbackRequirements must be an array");
  return sceneRenderPackage;
}

function validateLessonVisualSequence(sequence) {
  assert(sequence && typeof sequence === "object", "lessonVisualSequence is required");
  assert(
    sequence.contractType === LESSON_PRODUCTION_CONTRACT_TYPE,
    `lessonVisualSequence.contractType must be ${LESSON_PRODUCTION_CONTRACT_TYPE}`
  );
  assert(
    sequence.contractVersion === LESSON_PRODUCTION_CONTRACT_VERSION,
    `lessonVisualSequence.contractVersion must be ${LESSON_PRODUCTION_CONTRACT_VERSION}`
  );
  for (const field of [
    "lessonProductionId",
    "lessonPackageId",
    "childId",
    "skillId",
    "createdAt",
  ]) {
    assertString(sequence[field], `lessonVisualSequence.${field}`);
  }
  assert(sequence.missionId === null || typeof sequence.missionId === "string", "lessonVisualSequence.missionId must be null or string");
  assert(Number.isInteger(sequence.sceneCount) && sequence.sceneCount === 6, "lessonVisualSequence.sceneCount must be 6");
  assert(
    Object.values(LESSON_PRODUCTION_STATUS).includes(sequence.status),
    `lessonVisualSequence.status must be one of ${Object.values(LESSON_PRODUCTION_STATUS).join(", ")}`
  );
  assert(sequence.continuityContext && typeof sequence.continuityContext === "object", "lessonVisualSequence.continuityContext is required");
  assert(Array.isArray(sequence.sceneAssets) && sequence.sceneAssets.length === 6, "lessonVisualSequence.sceneAssets must include 6 scenes");
  assert(sequence.sequenceManifest && typeof sequence.sequenceManifest === "object", "lessonVisualSequence.sequenceManifest is required");
  assert(sequence.qualitySummary && typeof sequence.qualitySummary === "object", "lessonVisualSequence.qualitySummary is required");
  assert(sequence.humanReviewSummary && typeof sequence.humanReviewSummary === "object", "lessonVisualSequence.humanReviewSummary is required");
  return sequence;
}

module.exports = {
  validateSceneRenderPackage,
  validateLessonVisualSequence,
};
