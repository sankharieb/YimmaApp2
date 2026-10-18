"use strict";

const { createStudioAssetQueryService } = require("./asset-query");

function createStudioProductionResolver(options = {}) {
  const assetQueryService = options.assetQueryService || createStudioAssetQueryService(options);

  function resolveRequest(request) {
    if (request == null) {
      return null;
    }
    return assetQueryService.resolveAsset({
      ...request,
      approvedOnly: true,
      preferPreferredVersion: true,
    });
  }

  function resolveLessonPlan(lessonPlan) {
    const resolvedScenes = lessonPlan.scenes.map((scene) => {
      const resolvedAssets = {
        environment: resolveRequest(scene.assetRequests.environment),
        pose: resolveRequest(scene.assetRequests.pose),
        expression: resolveRequest(scene.assetRequests.expression),
        object: resolveRequest(scene.assetRequests.object),
        companion: resolveRequest(scene.assetRequests.companion),
      };
      const unresolvedRequiredAssets = Object.entries(resolvedAssets)
        .filter(([key, value]) => key !== "companion" && value && value.resolved === false)
        .map(([key, value]) => ({
          slot: key,
          reason: value.reason,
          request: value.request,
        }));

      return {
        sceneId: scene.sceneId,
        sequence: scene.sequence,
        purpose: scene.purpose,
        instruction: scene.instruction,
        narration: scene.narration,
        caption: scene.caption,
        durationMs: scene.durationMs,
        emotionalTone: scene.emotionalTone,
        sensoryIntensity: scene.sensoryIntensity,
        originalAssetRequests: scene.assetRequests,
        resolvedAssets,
        unresolvedRequiredAssets,
        allRequiredAssetsResolved: unresolvedRequiredAssets.length === 0,
      };
    });

    return {
      lessonId: lessonPlan.lessonId,
      intent: lessonPlan.intent,
      title: lessonPlan.title,
      learnerProfile: lessonPlan.learnerProfile,
      outputIntent: lessonPlan.outputIntent,
      scenes: resolvedScenes,
    };
  }

  return {
    resolveLessonPlan,
  };
}

module.exports = {
  createStudioProductionResolver,
};
