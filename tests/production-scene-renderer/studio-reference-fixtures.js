"use strict";

const { createStudioAssetQueryService } = require("../../lib/yimma-studio/asset-query");
const {
  clone,
  buildRequest,
  buildContinuityState,
  buildBrushHairScene4TeachingAction,
} = require("./fixtures");

function buildStudioAsset(overrides = {}) {
  const assetId = overrides.assetId || "asset_default_v1";
  return {
    assetId,
    category: "object",
    semanticName: "default",
    semanticMeaning: "Controlled production reference.",
    version: 1,
    path: `assets/test/${assetId}.png`,
    format: "png",
    tags: [],
    usage: ["lesson_scene"],
    aliases: [],
    approved: true,
    editoriallyApproved: true,
    technicallyUsable: true,
    productionEligible: true,
    productionReady: true,
    fileExists: true,
    filenameExtension: "png",
    extensionMatchesDetectedFormat: true,
    transparencyStatus: "transparent",
    width: 1024,
    height: 1024,
    hasAlpha: true,
    hasTransparentPixels: true,
    preferred: true,
    canonical: false,
    sha256: (overrides.shaCharacter || assetId[0] || "a").repeat(64).slice(0, 64),
    learnerPackId: "generic_stylized_child_v1",
    provenanceType: "STUDIO_ORIGINAL_SYNTHETIC",
    privacyClassification: "SYNTHETIC_NON_PERSONAL",
    representsRealPerson: false,
    containsBiometricIdentity: false,
    privateSource: false,
    identityLockCompatible: true,
    ...overrides,
  };
}

function buildControlledAssets() {
  return [
    buildStudioAsset({ assetId: "environment_bathroom_v1", category: "environment", semanticName: "bathroom", preferred: true, shaCharacter: "a" }),
    buildStudioAsset({ assetId: "environment_bathroom_alt_v1", category: "environment", semanticName: "bathroom", preferred: false, shaCharacter: "b" }),
    buildStudioAsset({ assetId: "canonical_front_v1", category: "canonical", semanticName: "front", characterId: "yimma", canonical: true, shaCharacter: "c" }),
    buildStudioAsset({ assetId: "pose_brush_hair_v1", category: "pose", semanticName: "brush_hair", characterId: "yimma", preferred: true, shaCharacter: "d" }),
    buildStudioAsset({ assetId: "pose_brush_hair_v2", category: "pose", semanticName: "brush_hair", characterId: "yimma", version: 2, preferred: false, shaCharacter: "e" }),
    buildStudioAsset({ assetId: "pose_point_right_legacy_v1", category: "pose", semanticName: "point_right", characterId: "yimma", path: "assets/mascot/poses/mascot_point_right.png", preferred: true, shaCharacter: "f" }),
    buildStudioAsset({ assetId: "pose_point_right_v1", category: "pose", semanticName: "point_right", characterId: "yimma", path: "assets/mascot/poses/mascot_pose_point_right.png", preferred: false, shaCharacter: "1" }),
    buildStudioAsset({ assetId: "pose_idle_v1", category: "pose", semanticName: "idle", characterId: "yimma", shaCharacter: "2" }),
    buildStudioAsset({ assetId: "pose_celebrate_v4", category: "pose", semanticName: "celebrate", characterId: "yimma", version: 4, shaCharacter: "3" }),
    buildStudioAsset({ assetId: "pose_brush_hair_wrong_character_v1", category: "pose", semanticName: "brush_hair", characterId: "not_yimma", shaCharacter: "4" }),
    buildStudioAsset({ assetId: "learner_generic_stylized_child_v1", category: "learner", semanticName: "generic_stylized_child", canonical: true, shaCharacter: "5" }),
    buildStudioAsset({ assetId: "learner_pose_brush_hair_start_v1", category: "learner_pose", semanticName: "brush_hair_start", shaCharacter: "6" }),
    buildStudioAsset({ assetId: "learner_pose_brush_hair_downward_v1", category: "learner_pose", semanticName: "brush_hair_downward", shaCharacter: "7" }),
    buildStudioAsset({ assetId: "object_hair_brush_v1", category: "object", semanticName: "hair_brush", aliases: ["hairbrush"], shaCharacter: "8" }),
    buildStudioAsset({ assetId: "object_towel_v1", category: "object", semanticName: "towel", shaCharacter: "9" }),
    buildStudioAsset({ assetId: "companion_capybara_v1", category: "companion", semanticName: "calm_capybara", companionId: "capybara", shaCharacter: "a" }),
  ];
}

function createControlledAssetRegistry(assetOverrides) {
  const assets = assetOverrides || buildControlledAssets();
  const registry = {
    registryVersion: "1.0.0-test",
    generatedAt: "2026-08-08T05:00:00.000Z",
    assets: clone(assets),
  };
  return {
    loadRegistry: () => clone(registry),
    listAssets: (filters = {}) => clone(registry.assets.filter((asset) =>
      (!filters.category || asset.category === filters.category) &&
      (!filters.characterId || asset.characterId === filters.characterId) &&
      (!filters.semanticName || asset.semanticName === filters.semanticName)
    )),
    getAssetById: (assetId) => {
      const asset = registry.assets.find((entry) => entry.assetId === assetId);
      if (!asset) throw new Error(`Asset not found: ${assetId}`);
      return clone(asset);
    },
  };
}

function createControlledResolverOptions(assetOverrides) {
  const assetRegistry = createControlledAssetRegistry(assetOverrides);
  return {
    assetRegistry,
    assetQueryService: createStudioAssetQueryService({ assetRegistry }),
    now: "2026-08-08T05:00:01.000Z",
  };
}

function buildBrushHairStudioRequest(sceneIndex = 3) {
  const request = buildRequest("DRAFT");
  request.sceneIndex = sceneIndex;
  request.sceneRenderRequestId = `scene_render_request_brush_hair_${sceneIndex}`;
  request.sceneId = sceneIndex === 3 ? "brush_hair_demonstrate_starting_position" : "brush_hair_demonstrate_downward_stroke";
  request.scene.environmentSemanticName = "bathroom";
  request.yimma.canonicalIdentityId = "front";
  request.yimma.requiredPoseSemantic = "brush_hair";
  request.learner.learnerRepresentationId = "generic_stylized_child";
  request.learner.bodyPoseSemantic = sceneIndex === 3 ? "brush_hair_start" : "brush_hair_downward";
  request.objects[0].semanticName = "hair_brush";
  request.objects[0].assetId = null;
  request.objects[0].reference = null;
  request.companion = null;
  request.continuity = buildContinuityState(sceneIndex === 3 ? 1 : 2);
  request.continuity.environment.environmentAssetId = "environment_bathroom_v1";
  if (sceneIndex === 4) {
    request.educationalIntent.actionPhase = "MOVE";
    request.educationalIntent.scenePurpose = "Demonstrate one downward brushing stroke.";
    request.educationalIntent.teachingGoal = "Move the brush down through the hair.";
    request.educationalIntent.learnerAction = "Brush downward while maintaining contact.";
    request.educationalIntent.successCondition = "One continuous downward brushing action is visible.";
    request.teachingAction = buildBrushHairScene4TeachingAction();
    request.renderHints.motionDirection = { x: 0, y: 1 };
  }
  return request;
}

module.exports = {
  buildStudioAsset,
  buildControlledAssets,
  createControlledAssetRegistry,
  createControlledResolverOptions,
  buildBrushHairStudioRequest,
};
