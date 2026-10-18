const RENDERING_STRATEGIES = {
  REFERENCE_GENERATION: "REFERENCE_GENERATION",
  POSE_COMPOSITING: "POSE_COMPOSITING",
};

function normalizeFileName(targetFilename) {
  return typeof targetFilename === "string" ? targetFilename.trim().toLowerCase() : "";
}

function selectRenderingStrategy({ sceneNumber, targetFilename }) {
  const normalizedTargetFilename = normalizeFileName(targetFilename);
  const isBrushHairSceneTwo =
    sceneNumber === 2 && normalizedTargetFilename === "scene-02-find-hairbrush.png";

  if (isBrushHairSceneTwo) {
    return {
      renderingStrategy: RENDERING_STRATEGIES.POSE_COMPOSITING,
      generationMode: "environment_only",
      sceneKey: "brush_hair_scene_2",
    };
  }

  return {
    renderingStrategy: RENDERING_STRATEGIES.REFERENCE_GENERATION,
    generationMode: "reference_generation",
    sceneKey: null,
  };
}

module.exports = {
  RENDERING_STRATEGIES,
  selectRenderingStrategy,
};
