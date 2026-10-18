"use strict";
const { getPresentationScenePlans } = require("../instructional-models/yimmaLedTeachingEpisode");

function defineTransitionPlan(context) {
  const transitions = getPresentationScenePlans(context.lessonBlueprint).map((scene, index, allScenes) => {
    const nextScene = allScenes[index + 1] || null;
    return {
      sceneId: scene.sceneId,
      onSuccess: nextScene ? `advance_to:${nextScene.sceneId}` : "move_to_completion",
      onPartial: `repeat_or_support:${scene.sceneId}`,
      onNoResponse: `fallback:no_response:${scene.sceneId}`,
      onFrustration: `fallback:frustration:${scene.sceneId}`,
      onCaregiverInterrupt: `fallback:caregiver_interruption:${scene.sceneId}`,
    };
  });

  return {
    transitions,
  };
}

module.exports = {
  defineTransitionPlan,
};
