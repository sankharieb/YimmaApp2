"use strict";

function createSceneContinuityContext({ lessonPackage, characterContext }) {
  return {
    characterId: "yimma",
    characterAssetVersion: characterContext.characterEntry.version,
    learnerRepresentationId: "learner_child_neutral_v1",
    environmentId: "bathroom_mirror_counter",
    environmentLayoutVersion: "brush_hair_bathroom_layout_v1",
    mirrorPosition: { x: 736, y: 120, width: 188, height: 206 },
    sinkOrVanityPosition: { x: 640, y: 368, width: 286, height: 186 },
    hairbrushAssetId: "hairbrush_object",
    lightingStyle: "soft_morning_lesson_light",
    colorPalette: ["#f4e4eb", "#fff6f7", "#d9edf6", "#c89adf", "#6f4c90"],
    cameraLanguage: "calm_medium_wide_child_safe",
    imageDimensions: { width: 1024, height: 768 },
    visualStyle: "integrated_autism_friendly_teaching_scene",
    qualityTier: lessonPackage.productionRequirements?.qualityTier || "production",
  };
}

function assertContinuityStable(continuityContext, sceneAssets = []) {
  for (const sceneAsset of sceneAssets) {
    const snapshot = sceneAsset.continuitySnapshot || {};
    if (snapshot.characterAssetVersion !== continuityContext.characterAssetVersion) {
      throw new Error("[lessonProduction] Continuity drift detected: characterAssetVersion");
    }
    if (snapshot.environmentLayoutVersion !== continuityContext.environmentLayoutVersion) {
      throw new Error("[lessonProduction] Continuity drift detected: environmentLayoutVersion");
    }
    if (snapshot.hairbrushAssetId !== continuityContext.hairbrushAssetId) {
      throw new Error("[lessonProduction] Continuity drift detected: hairbrushAssetId");
    }
  }
}

module.exports = {
  createSceneContinuityContext,
  assertContinuityStable,
};
