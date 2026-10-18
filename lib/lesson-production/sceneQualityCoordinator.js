"use strict";

function validateSceneAsset(sceneAsset) {
  if (!sceneAsset || typeof sceneAsset !== "object") {
    throw new Error("sceneAsset is required");
  }
  if (typeof sceneAsset.sceneAssetId !== "string" || !sceneAsset.sceneAssetId.trim()) {
    throw new Error("sceneAsset.sceneAssetId is required");
  }
  if (sceneAsset.status !== "generated") {
    throw new Error(`sceneAsset.status must be generated, received: ${sceneAsset.status}`);
  }
  if (!sceneAsset.imagePath || !sceneAsset.previewImage?.data) {
    throw new Error("sceneAsset must include imagePath and previewImage data");
  }
  return sceneAsset;
}

function summarizeSceneQuality(sceneAssets = []) {
  const generatedCount = sceneAssets.filter((entry) => entry.status === "generated").length;
  const failedScenes = sceneAssets
    .filter((entry) => entry.status !== "generated")
    .map((entry) => entry.sceneIndex);

  return {
    generatedCount,
    failedScenes,
    allScenesGenerated: generatedCount === sceneAssets.length,
    sequenceQualityStatus: failedScenes.length === 0 ? "ready_for_review" : "partial",
  };
}

module.exports = {
  validateSceneAsset,
  summarizeSceneQuality,
};
