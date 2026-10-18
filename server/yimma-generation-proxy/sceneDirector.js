const { resolvePose } = require("./poseLibrary");
const { resolveObject } = require("./objectLibrary");
const { getScenePlacementTemplate } = require("./scenePlacementRegistry");

const RENDER_PLAN_VERSION = "scene-director-v1";

function buildSceneTwoDecision(template) {
  return {
    sceneNumber: template.sceneNumber,
    lessonCategory: template.lessonCategory,
    scenePurpose: template.scenePurpose,
    selectedPoseId: "pose_pointing_right",
    selectedObjectIds: ["hairbrush"],
    placement: {
      anchor: "left",
      scale: 0.58,
      lookDirection: "hairbrush",
    },
    lookTarget: "hairbrush",
    decisionReason: {
      pose: "Scene asks child to find an object, so Yimma points toward the object.",
      object: "Hairbrush is the target object for this scene.",
      placement: "Yimma is placed left so the hairbrush remains visible on the counter.",
    },
  };
}

function buildSceneLayers(template, selectedPose, selectedObjects) {
  const layers = [];

  layers.push({
    id: "yimma",
    layerType: "character",
    layerRole: "CHARACTER",
    pose: selectedPose.pose.id,
    assetPath: selectedPose.pose.assetPath,
    anchor: template.placement.character.anchor,
    scale: template.placement.character.scale,
    lookDirection: template.placement.character.lookDirection,
    supportSurface: template.placement.character.supportSurface,
    allowedScaleRange: template.placement.character.allowedScaleRange,
    perspectiveRotationDegrees: template.placement.character.perspectiveRotationDegrees || 0,
  });

  return layers;
}

function buildRenderPlan(sceneKey) {
  const template = getScenePlacementTemplate(sceneKey);
  if (!template) {
    throw new Error(`Scene placement template not found for scene key: ${sceneKey}`);
  }

  let sceneDecision;
  if (sceneKey === "brush_hair_scene_2") {
    sceneDecision = buildSceneTwoDecision(template);
  } else {
    throw new Error(`Scene Director does not support scene key yet: ${sceneKey}`);
  }

  const selectedPose = resolvePose(sceneDecision.selectedPoseId);
  const selectedObjects = sceneDecision.selectedObjectIds.map((objectId) => ({
    requestedId: objectId,
    ...resolveObject(objectId),
  }));

  const missingObjects = selectedObjects
    .filter((entry) => !entry.available)
    .map((entry) => ({
      id: entry.requestedId,
      reason: entry.missingReason,
    }));

  return {
    renderPlanVersion: RENDER_PLAN_VERSION,
    sceneNumber: sceneDecision.sceneNumber,
    lessonCategory: sceneDecision.lessonCategory,
    scenePurpose: sceneDecision.scenePurpose,
    selectedPose: selectedPose.pose.id,
    selectedPoseAssetPath: selectedPose.pose.assetPath,
    selectedObjects: selectedObjects
      .filter((entry) => entry.object)
      .map((entry) => ({
        id: entry.object.id,
        filePath: entry.object.filePath,
        available: entry.available,
        renderMode: "environment_native",
      })),
    placement: sceneDecision.placement,
    placementMetadata: template.placement.character,
    lookTarget: sceneDecision.lookTarget,
    decisionReason: sceneDecision.decisionReason,
    poseFallbackUsed: selectedPose.fallbackUsed,
    poseFallbackReason: selectedPose.fallbackReason,
    missingObjects,
    selectedLayers: buildSceneLayers(template, selectedPose, selectedObjects),
    occlusionMasks: template.placement.occlusionMasks || [],
    canvas: template.canvas,
    title: template.title,
  };
}

module.exports = {
  RENDER_PLAN_VERSION,
  buildRenderPlan,
};
