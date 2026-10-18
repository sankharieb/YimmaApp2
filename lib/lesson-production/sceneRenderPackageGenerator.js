"use strict";

const { createSceneContinuityContext } = require("./sceneContinuityContext");
const { resolveSceneAssets } = require("./sceneAssetResolver");
const { resolveYimmaPoseForScene, createPoseAssetError } = require("./yimmaPoseResolver");
const {
  SCENE_RENDER_PACKAGE_CONTRACT_TYPE,
  SCENE_RENDER_PACKAGE_CONTRACT_VERSION,
} = require("./lessonProductionTypes");

function buildCompositionPlan(sceneIndex, continuityContext) {
  const basePlan = {
    canvas: continuityContext.imageDimensions,
    yimmaPlacement: { x: 118, y: 210, width: 258, height: 372 },
    childPlacement: { x: 512, y: 220, width: 250, height: 372 },
    mirrorPlacement: continuityContext.mirrorPosition,
    sinkPlacement: continuityContext.sinkOrVanityPosition,
    hairbrushPlacement: { x: 708, y: 392, width: 102, height: 42 },
    contactShadow: true,
  };

  switch (sceneIndex) {
    case 1:
      return {
        ...basePlan,
        yimmaPlacement: { x: 116, y: 214, width: 252, height: 368 },
        childPlacement: { x: 534, y: 238, width: 222, height: 340 },
      };
    case 2:
      return {
        ...basePlan,
        hairbrushPlacement: { x: 730, y: 390, width: 112, height: 46 },
      };
    case 3:
      return {
        ...basePlan,
        hairbrushPlacement: { x: 596, y: 338, width: 86, height: 32 },
      };
    case 4:
      return {
        ...basePlan,
        hairbrushPlacement: { x: 616, y: 278, width: 92, height: 34 },
      };
    case 5:
      return {
        ...basePlan,
        childPlacement: { x: 520, y: 214, width: 244, height: 362 },
        hairbrushPlacement: { x: 620, y: 292, width: 92, height: 34 },
      };
    case 6:
      return {
        ...basePlan,
        childPlacement: { x: 532, y: 228, width: 228, height: 348 },
        hairbrushPlacement: { x: 742, y: 410, width: 92, height: 34 },
      };
    default:
      return basePlan;
  }
}

async function generateSceneRenderPackages({
  lessonPackage,
  characterContext,
  projectRoot = process.cwd(),
}) {
  const continuityContext = createSceneContinuityContext({
    lessonPackage,
    characterContext,
  });
  const resolvedAssets = resolveSceneAssets({ projectRoot });

  const poseResults = new Map();
  const poseFailures = [];
  const scenePoseDiagnostics = [];
  for (const sceneBlueprint of lessonPackage.sceneBlueprints.slice(0, 6)) {
    try {
      const pose = await resolveYimmaPoseForScene({
        sceneIndex: sceneBlueprint.sceneIndex,
        projectRoot,
      });
      poseResults.set(sceneBlueprint.sceneIndex, pose);
      scenePoseDiagnostics.push({
        sceneIndex: sceneBlueprint.sceneIndex,
        ...pose.diagnostics,
      });
    } catch (error) {
      const candidatesEvaluated = error.details?.candidatesEvaluated || [];
      const bestCandidate = candidatesEvaluated[0] || null;
      const failure = {
        code: error.code || "POSE_ASSET_RESOLUTION_FAILED",
        sceneIndex: sceneBlueprint.sceneIndex,
        poseId: error.details?.semanticPose || null,
        semanticPose: error.details?.semanticPose || null,
        resolvedAssetId: null,
        relativePath: null,
        detectedFormat: bestCandidate?.detectedFormat || error.details?.detectedFormat || null,
        hasAlpha: bestCandidate?.hasAlpha || false,
        hasTransparentPixels: bestCandidate?.hasTransparentPixels || false,
        editoriallyApproved: bestCandidate?.editoriallyApproved || false,
        technicallyUsable: bestCandidate?.technicallyUsable || false,
        productionEligible: bestCandidate?.productionEligible || false,
        preferred: bestCandidate?.preferred || false,
        candidatesEvaluated,
        message: error.message,
      };
      poseFailures.push(failure);
      scenePoseDiagnostics.push(failure);
    }
  }

  if (poseFailures.length > 0) {
    throw createPoseAssetError(
      "POSE_ASSET_RESOLUTION_FAILED",
      "[lessonProduction] One or more semantic poses have no production-eligible Studio asset.",
      { missingOrInvalidPoses: poseFailures, scenePoseDiagnostics }
    );
  }

  const sceneRenderPackages = [];
  for (const sceneBlueprint of lessonPackage.sceneBlueprints.slice(0, 6)) {
    const pose = poseResults.get(sceneBlueprint.sceneIndex);
    sceneRenderPackages.push({
      contractType: SCENE_RENDER_PACKAGE_CONTRACT_TYPE,
      contractVersion: SCENE_RENDER_PACKAGE_CONTRACT_VERSION,
      sceneRenderPackageId: `${lessonPackage.lessonPackageId}_scene_${String(sceneBlueprint.sceneIndex).padStart(2, "0")}`,
      lessonPackageId: lessonPackage.lessonPackageId,
      sceneId: sceneBlueprint.sceneId,
      sceneIndex: sceneBlueprint.sceneIndex,
      title: sceneBlueprint.title,
      purpose: sceneBlueprint.purpose,
      educationalObjective: sceneBlueprint.educationalObjective,
      environmentPlan: {
        environmentId: continuityContext.environmentId,
        backgroundAssetId: resolvedAssets.background.assetId,
        mirrorAssetId: resolvedAssets.mirror.assetId,
        sinkAssetId: resolvedAssets.sink.assetId,
      },
      characterPlan: {
        characterId: continuityContext.characterId,
        poseId: pose.poseId,
        poseAssetPath: pose.absolutePath,
        identityLocked: true,
      },
      learnerPlan: {
        learnerRepresentationId: continuityContext.learnerRepresentationId,
        learnerAction: sceneBlueprint.learnerAction,
      },
      objectPlan: {
        primaryObjectId: continuityContext.hairbrushAssetId,
        visibleObjects: ["mirror_object", "sink_object", "hairbrush_object"],
      },
      cameraPlan: sceneBlueprint.cameraPlan,
      compositionPlan: buildCompositionPlan(sceneBlueprint.sceneIndex, continuityContext),
      lightingPlan: {
        style: continuityContext.lightingStyle,
        emotionalTone: sceneBlueprint.emotionalTone,
      },
      sensoryPlan: {
        constraints: sceneBlueprint.sensoryConstraints,
        soundIntent: sceneBlueprint.soundIntent,
      },
      continuityRequirements: continuityContext,
      requiredAssets: {
        background: resolvedAssets.background.absolutePath,
        mirror: resolvedAssets.mirror.absolutePath,
        sink: resolvedAssets.sink.absolutePath,
        hairbrush: resolvedAssets.hairbrush.absolutePath,
        yimmaPose: pose.absolutePath,
      },
      qualityRequirements: [
        "integrated_scene_not_sticker_layout",
        "locked_yimma_identity",
        "clear_brush_hair_teaching_action",
        "sensory_safe_background",
      ],
      fallbackRequirements: [
        "fail_if_pose_missing",
        "fail_if_pose_lacks_alpha",
        "fail_if_continuity_drifts",
      ],
      poseDiagnostics: pose.diagnostics,
    });
  }

  return {
    continuityContext,
    sceneRenderPackages,
  };
}

module.exports = {
  generateSceneRenderPackages,
};
