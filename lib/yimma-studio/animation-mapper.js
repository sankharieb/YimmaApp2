"use strict";

function createStudioAnimationMapper() {
  function mapResolvedLesson(resolvedLesson) {
    const scenes = resolvedLesson.scenes.map((scene) => {
      const primaryAsset = scene.resolvedAssets.lesson_scene?.asset || scene.resolvedAssets.pose?.asset || scene.resolvedAssets.environment?.asset || null;
      return {
        sceneId: scene.sceneId,
        animationPlan: {
          mode: "static_still",
          primaryAssetId: primaryAsset ? primaryAsset.assetId : null,
          durationMs: scene.durationMs,
          motionTreatment: {
            type: "gentle_camera_push",
            intensity: "low",
          },
          notes: [
            "Static still selected for current production foundation.",
            "No false claim of full animation.",
          ],
        },
      };
    });

    return {
      lessonId: resolvedLesson.lessonId,
      scenes,
    };
  }

  return {
    mapResolvedLesson,
  };
}

module.exports = {
  createStudioAnimationMapper,
};
