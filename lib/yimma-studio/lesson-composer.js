"use strict";

const { normalizeLessonInput, validateLessonPlan } = require("./lesson-schema");
const { createScenePlan } = require("./scene-composer");

function buildBrushHairPilotScenes(normalizedInput) {
  const shared = {
    environment: {
      category: "environment",
      semanticName: "bathroom",
      tags: ["hygiene", "mirror"],
    },
    object: {
      category: "object",
      semanticName: "hair_brush",
      tags: ["hygiene", "brush_hair"],
    },
    companion: {
      category: "companion",
      semanticName: "neutral",
      companionId: "capybara",
      tags: ["supportive", "calm"],
    },
  };

  return [
    createScenePlan({
      sceneId: "scene_01_intro",
      sequence: 1,
      purpose: "introduction",
      instruction: "It is time to brush your hair.",
      narration: "It is time to brush your hair.",
      caption: "Brush your hair",
      durationMs: 4500,
      pose: { category: "pose", semanticName: "idle", characterId: "yimma", tags: ["intro"] },
      expression: { category: "expression", semanticName: "encouraging", characterId: "yimma", tags: ["calm"] },
      companion: shared.companion,
      environment: shared.environment,
      object: null,
    }),
    createScenePlan({
      sceneId: "scene_02_walk_to_mirror",
      sequence: 2,
      purpose: "preparation",
      instruction: "Walk to the mirror.",
      narration: "Walk to the mirror.",
      caption: "Walk to the mirror",
      durationMs: 4000,
      pose: { category: "pose", semanticName: "walking", characterId: "yimma", tags: ["mirror"] },
      expression: { category: "expression", semanticName: "calm", characterId: "yimma", tags: ["supportive"] },
      environment: shared.environment,
      object: { category: "object", semanticName: "mirror", tags: ["bathroom"] },
      companion: null,
    }),
    createScenePlan({
      sceneId: "scene_03_find_hairbrush",
      sequence: 3,
      purpose: "demonstration",
      instruction: "Find the hairbrush.",
      narration: "Find the hairbrush.",
      caption: "Find the hairbrush",
      durationMs: 4500,
      pose: { category: "pose", semanticName: "look_right", characterId: "yimma", tags: ["find_object"] },
      expression: { category: "expression", semanticName: "curious", characterId: "yimma", tags: ["focus"] },
      environment: shared.environment,
      object: shared.object,
    }),
    createScenePlan({
      sceneId: "scene_04_pick_up_brush",
      sequence: 4,
      purpose: "guided_action",
      instruction: "Pick up the hairbrush.",
      narration: "Pick up the hairbrush.",
      caption: "Pick up the brush",
      durationMs: 5000,
      pose: { category: "pose", semanticName: "pick_up_object", characterId: "yimma", tags: ["brush_hair"] },
      expression: { category: "expression", semanticName: "encouraging", characterId: "yimma", tags: ["supportive"] },
      environment: shared.environment,
      object: shared.object,
    }),
    createScenePlan({
      sceneId: "scene_05_place_brush_on_hair",
      sequence: 5,
      purpose: "demonstration",
      instruction: "Put the brush gently on your hair.",
      narration: "Put the brush gently on your hair.",
      caption: "Brush on hair",
      durationMs: 5000,
      pose: { category: "pose", semanticName: "brush_hair", characterId: "yimma", tags: ["gentle"] },
      expression: { category: "expression", semanticName: "calm", characterId: "yimma", tags: ["gentle"] },
      environment: shared.environment,
      object: shared.object,
    }),
    createScenePlan({
      sceneId: "scene_06_brush_down_slowly",
      sequence: 6,
      purpose: "repetition",
      instruction: "Brush down slowly.",
      narration: "Brush down slowly.",
      caption: "Brush down slowly",
      durationMs: 5200,
      pose: { category: "pose", semanticName: "brush_hair", characterId: "yimma", tags: ["slow"] },
      expression: { category: "expression", semanticName: "encouraging", characterId: "yimma", tags: ["slow"] },
      environment: shared.environment,
      object: shared.object,
      repetition: "high",
    }),
    createScenePlan({
      sceneId: "scene_07_brush_one_side",
      sequence: 7,
      purpose: "guided_action",
      instruction: "Brush one side.",
      narration: "Brush one side.",
      caption: "Brush one side",
      durationMs: 4500,
      pose: { category: "pose", semanticName: "brush_hair", characterId: "yimma", tags: ["one_side"] },
      expression: { category: "expression", semanticName: "focused", characterId: "yimma", tags: ["guided"] },
      environment: shared.environment,
      object: shared.object,
    }),
    createScenePlan({
      sceneId: "scene_08_brush_other_side",
      sequence: 8,
      purpose: "guided_action",
      instruction: "Brush the other side.",
      narration: "Brush the other side.",
      caption: "Brush the other side",
      durationMs: 4500,
      pose: { category: "pose", semanticName: "brush_hair", characterId: "yimma", tags: ["other_side"] },
      expression: { category: "expression", semanticName: "focused", characterId: "yimma", tags: ["guided"] },
      environment: shared.environment,
      object: shared.object,
    }),
    createScenePlan({
      sceneId: "scene_09_check_mirror",
      sequence: 9,
      purpose: "completion",
      instruction: "Check the mirror.",
      narration: "Check the mirror.",
      caption: "Check the mirror",
      durationMs: 4000,
      pose: { category: "pose", semanticName: "point_right", characterId: "yimma", tags: ["mirror_check"] },
      expression: { category: "expression", semanticName: "proud", characterId: "yimma", tags: ["check"] },
      environment: shared.environment,
      object: { category: "object", semanticName: "mirror", tags: ["bathroom"] },
    }),
    createScenePlan({
      sceneId: "scene_10_celebrate",
      sequence: 10,
      purpose: "celebration",
      instruction: "You did it. Great job brushing your hair.",
      narration: "You did it. Great job brushing your hair.",
      caption: "Great job",
      durationMs: 4200,
      pose: { category: "pose", semanticName: "celebrate", characterId: "yimma", tags: ["success"] },
      expression: { category: "expression", semanticName: "celebrating", characterId: "yimma", tags: ["success"] },
      environment: shared.environment,
      object: null,
      companion: shared.companion,
      reinforcement: "specific_praise",
    }),
  ].map((scene) => ({
    ...scene,
    lessonTags: ["brush_hair", normalizedInput.intent],
  }));
}

function createStudioLessonComposer() {
  function composeLesson(input = {}) {
    const normalizedInput = normalizeLessonInput(input);
    if (normalizedInput.intent !== "teach_brush_hair") {
      throw new Error(`[yimma-studio] Unsupported studio lesson intent: ${normalizedInput.intent}`);
    }
    const plan = {
      lessonPlanVersion: "1.0.0",
      lessonId: normalizedInput.lessonId,
      intent: normalizedInput.intent,
      title: normalizedInput.title,
      outputIntent: normalizedInput.outputIntent,
      learnerProfile: normalizedInput.learnerProfile,
      emotionalTone: "calm_supportive",
      sensoryIntensity: "low",
      scenes: buildBrushHairPilotScenes(normalizedInput),
    };
    return validateLessonPlan(plan);
  }

  return {
    composeLesson,
  };
}

module.exports = {
  createStudioLessonComposer,
};
