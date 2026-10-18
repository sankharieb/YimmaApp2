"use strict";

function buildLayer(type, resolvedAsset, zIndex) {
  if (!resolvedAsset || resolvedAsset.resolved !== true) {
    return null;
  }
  return {
    type,
    assetId: resolvedAsset.assetId,
    path: resolvedAsset.path,
    zIndex,
  };
}

function createStudioRenderManifestBuilder() {
  function buildRenderManifest(input) {
    const { lessonPlan, resolvedLesson, animationPlan, narrationPlan } = input;
    let currentStart = 0;
    const scenes = resolvedLesson.scenes.map((scene) => {
      const mappedAnimation = animationPlan.scenes.find((entry) => entry.sceneId === scene.sceneId);
      const mappedNarration = narrationPlan.scenes.find((entry) => entry.sceneId === scene.sceneId);
      const manifestScene = {
        sceneId: scene.sceneId,
        startMs: currentStart,
        durationMs: scene.durationMs,
        layers: [
          buildLayer("environment", scene.resolvedAssets.environment, 0),
          buildLayer("object", scene.resolvedAssets.object, 5),
          buildLayer("character", scene.resolvedAssets.pose, 10),
          buildLayer("expression", scene.resolvedAssets.expression, 11),
          buildLayer("companion", scene.resolvedAssets.companion, 12),
        ].filter(Boolean),
        animationPlan: mappedAnimation ? mappedAnimation.animationPlan : null,
        narrationPlan: mappedNarration ? mappedNarration.narrationPlan : null,
        captionPlan: mappedNarration
          ? {
              text: mappedNarration.narrationPlan.caption,
              enabled: true,
            }
          : null,
        transitionIn: { type: lessonPlan.scenes.find((entry) => entry.sceneId === scene.sceneId).transitionIn },
        transitionOut: { type: lessonPlan.scenes.find((entry) => entry.sceneId === scene.sceneId).transitionOut },
      };
      currentStart += scene.durationMs;
      return manifestScene;
    });

    return {
      renderManifestVersion: "1.0",
      lessonId: lessonPlan.lessonId,
      outputIntent: lessonPlan.outputIntent,
      canvas: {
        width: 1920,
        height: 1080,
        frameRate: 30,
        aspectRatio: "16:9",
      },
      audio: {
        narrationEnabled: true,
        captionsEnabled: true,
        backgroundMusicEnabled: false,
      },
      scenes,
      totalDurationMs: scenes.reduce((sum, scene) => sum + scene.durationMs, 0),
      validation: {
        allRequiredAssetsResolved: resolvedLesson.scenes.every((scene) => scene.allRequiredAssetsResolved),
        allAssetsApproved: resolvedLesson.scenes.every((scene) =>
          Object.values(scene.resolvedAssets)
            .filter((entry) => entry && entry.resolved === true)
            .every((entry) => entry.asset.editoriallyApproved === true)
        ),
        allAssetsProductionEligible: resolvedLesson.scenes.every((scene) =>
          Object.values(scene.resolvedAssets)
            .filter((entry) => entry && entry.resolved === true)
            .every((entry) => entry.asset.productionEligible === true)
        ),
        renderReady: false,
      },
    };
  }

  return {
    buildRenderManifest,
  };
}

module.exports = {
  createStudioRenderManifestBuilder,
};
