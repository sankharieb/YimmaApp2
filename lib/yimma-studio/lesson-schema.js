"use strict";

const SUPPORTED_OUTPUT_INTENTS = Object.freeze(["training_video"]);
const SUPPORTED_LESSON_INTENTS = Object.freeze(["teach_brush_hair"]);
const SUPPORTED_SCENE_PURPOSES = Object.freeze([
  "introduction",
  "preparation",
  "demonstration",
  "guided_action",
  "repetition",
  "safety",
  "correction",
  "reinforcement",
  "celebration",
  "completion",
]);

function clone(value) {
  return JSON.parse(JSON.stringify(value));
}

function assert(condition, message) {
  if (!condition) {
    throw new Error(`[yimma-studio] ${message}`);
  }
}

function normalizeLessonInput(input = {}) {
  const normalized = {
    lessonId: input.lessonId || "brush_hair_basic",
    intent: input.intent || "teach_brush_hair",
    title: input.title || "Brush Your Hair",
    learnerProfile: {
      supportLevel: input.learnerProfile?.supportLevel || "moderate",
      languageLevel: input.learnerProfile?.languageLevel || "simple",
      sensoryPreference: input.learnerProfile?.sensoryPreference || "calm",
      repetitionLevel: input.learnerProfile?.repetitionLevel || "high",
    },
    outputIntent: input.outputIntent || "training_video",
  };

  assert(SUPPORTED_LESSON_INTENTS.includes(normalized.intent), `Unsupported lesson intent: ${normalized.intent}`);
  assert(
    SUPPORTED_OUTPUT_INTENTS.includes(normalized.outputIntent),
    `Unsupported output intent: ${normalized.outputIntent}`
  );
  return normalized;
}

function validateAssetRequest(request, label) {
  if (request == null) {
    return;
  }
  assert(typeof request.category === "string" && request.category.length > 0, `${label} asset request requires category`);
  assert(
    typeof request.semanticName === "string" && request.semanticName.length > 0,
    `${label} asset request requires semanticName`
  );
}

function validateScenePlan(scene) {
  assert(typeof scene.sceneId === "string" && scene.sceneId.length > 0, "Scene requires sceneId");
  assert(Number.isInteger(scene.sequence) && scene.sequence > 0, `Scene ${scene.sceneId} requires positive sequence`);
  assert(SUPPORTED_SCENE_PURPOSES.includes(scene.purpose), `Scene ${scene.sceneId} uses unsupported purpose '${scene.purpose}'`);
  assert(typeof scene.instruction === "string" && scene.instruction.length > 0, `Scene ${scene.sceneId} requires instruction`);
  assert(typeof scene.narration === "string", `Scene ${scene.sceneId} requires narration`);
  assert(typeof scene.caption === "string", `Scene ${scene.sceneId} requires caption`);
  assert(Number.isInteger(scene.durationMs) && scene.durationMs > 0, `Scene ${scene.sceneId} requires positive durationMs`);
  validateAssetRequest(scene.assetRequests.environment, `${scene.sceneId}.environment`);
  validateAssetRequest(scene.assetRequests.pose, `${scene.sceneId}.pose`);
  validateAssetRequest(scene.assetRequests.expression, `${scene.sceneId}.expression`);
  validateAssetRequest(scene.assetRequests.object, `${scene.sceneId}.object`);
  validateAssetRequest(scene.assetRequests.companion, `${scene.sceneId}.companion`);
}

function validateLessonPlan(plan) {
  assert(typeof plan.lessonId === "string" && plan.lessonId.length > 0, "Lesson plan requires lessonId");
  assert(Array.isArray(plan.scenes) && plan.scenes.length > 0, "Lesson plan requires scenes");
  for (const scene of plan.scenes) {
    validateScenePlan(scene);
  }
  return clone(plan);
}

module.exports = {
  SUPPORTED_OUTPUT_INTENTS,
  SUPPORTED_LESSON_INTENTS,
  SUPPORTED_SCENE_PURPOSES,
  normalizeLessonInput,
  validateScenePlan,
  validateLessonPlan,
};
