"use strict";

const { prepareBrushHairProductionMotion, persistBrushHairProductionMotion } = require("../lib/production-motion");

try {
  const artifact = prepareBrushHairProductionMotion({ projectRoot: process.cwd() });
  const persisted = persistBrushHairProductionMotion(artifact, { projectRoot: process.cwd() });
  console.log(JSON.stringify({
    artifactPath: persisted.relativePath,
    sourceLessonPackageId: artifact.sourceLessonPackage.lessonPackageId,
    sceneCount: artifact.scenePreparations.length,
    motionBlueprintReadyScenes: artifact.motionBlueprintReadyScenes,
    animationExecutionEligibleScenes: artifact.animationExecutionEligibleScenes,
    motionSynthesisRequiredScenes: artifact.motionSynthesisRequiredScenes,
    hairbrushAssetId: artifact.resolvedAssets.hairbrush.assetId,
    artifactSha256: artifact.artifactSha256,
    networkCalls: artifact.networkCalls,
    imageGeneration: artifact.imageGeneration,
    videoGeneration: artifact.videoGeneration,
  }, null, 2));
} catch (error) {
  console.error(error instanceof Error ? error.stack || error.message : error);
  process.exit(1);
}
