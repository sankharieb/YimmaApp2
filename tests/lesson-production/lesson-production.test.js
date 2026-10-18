"use strict";

const fs = require("fs");
const os = require("os");
const path = require("path");
const assert = require("assert");
const sharp = require("sharp");
const { createLessonProductionService } = require("../../lib/lesson-production/lessonProductionService");
const {
  validatePoseAsset,
  resolveYimmaPoseForScene,
} = require("../../lib/lesson-production/yimmaPoseResolver");
const { createLessonComposerService } = require("../../lib/lesson-composer/lessonComposerService");
const { createPipelineOrchestrator } = require("../../lib/yimma-os/pipelineOrchestrator");
const { createCharacterAssetRegistry } = require("../../lib/character-library/characterAssetRegistry");

async function createOpaquePng(filePath) {
  await sharp({
    create: {
      width: 16,
      height: 16,
      channels: 3,
      background: { r: 255, g: 255, b: 255 },
    },
  })
    .png()
    .toFile(filePath);
}

async function createTransparentPng(filePath) {
  await sharp({
    create: {
      width: 16,
      height: 16,
      channels: 4,
      background: { r: 0, g: 0, b: 0, alpha: 0 },
    },
  })
    .composite([
      {
        input: Buffer.from(
          '<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16"><circle cx="8" cy="8" r="4" fill="#ff99cc" /></svg>'
        ),
        left: 0,
        top: 0,
      },
    ])
    .png()
    .toFile(filePath);
}

async function createJpegRenamedPng(filePath) {
  const buffer = await sharp({
    create: {
      width: 16,
      height: 16,
      channels: 3,
      background: { r: 240, g: 240, b: 240 },
    },
  })
    .jpeg()
    .toBuffer();
  fs.writeFileSync(filePath, buffer);
}

async function expectPoseError(promiseFactory, code) {
  let caught = null;
  try {
    await promiseFactory();
  } catch (error) {
    caught = error;
  }
  assert(caught, `Expected ${code} error`);
  assert.strictEqual(caught.code, code);
}

async function runLessonProductionTests() {
  const tempRoot = fs.mkdtempSync(path.join(os.tmpdir(), "lesson-production-"));
  const lessonComposerService = createLessonComposerService({
    dataRoot: path.join(tempRoot, "lesson-composer"),
  });
  const pipelineOrchestrator = createPipelineOrchestrator({
    dataRoot: path.join(tempRoot, "pipeline-runs"),
    pipelineContext: {
      childId: "lesson_child",
      requestedSkill: "brush_hair",
    },
  });
  const pipelineResult = pipelineOrchestrator.runPipeline();
  const service = createLessonProductionService({
    projectRoot: path.resolve(__dirname, "../.."),
    dataRoot: path.join(tempRoot, "lesson-production"),
    lessonComposerService,
  });
  const originalLessonPackage = lessonComposerService.composeLessonPackage({
    childId: pipelineResult.artifacts.developmentSnapshot.childId,
    skillId: "brush_hair",
    developmentSnapshot: pipelineResult.artifacts.developmentSnapshot,
    growthPlan: pipelineResult.artifacts.growthPlan,
    sessionConstraints: {
      requireRequestedSkill: true,
    },
  });
  const originalLessonPackageSnapshot = JSON.parse(JSON.stringify(originalLessonPackage));
  const registry = createCharacterAssetRegistry({
    projectRoot: path.resolve(__dirname, "../.."),
  });
  const characterEntry = registry.getCharacter("yimma");
  const approvedPoseIds = (characterEntry.approvedPoses || []).map((entry) => entry.id);

  const tempAssets = path.join(tempRoot, "assets");
  fs.mkdirSync(tempAssets, { recursive: true });
  const missingPosePath = path.join(tempAssets, "missing.png");
  const opaquePngPath = path.join(tempAssets, "opaque.png");
  const fakePngPath = path.join(tempAssets, "fake.png");
  const transparentPngPath = path.join(tempAssets, "transparent.png");

  await createOpaquePng(opaquePngPath);
  await createJpegRenamedPng(fakePngPath);
  await createTransparentPng(transparentPngPath);

  await expectPoseError(
    () => validatePoseAsset(missingPosePath, approvedPoseIds, "point_right"),
    "POSE_ASSET_MISSING"
  );
  await expectPoseError(
    () => validatePoseAsset(fakePngPath, approvedPoseIds, "point_right"),
    "POSE_ASSET_NOT_PNG"
  );
  await expectPoseError(
    () => validatePoseAsset(opaquePngPath, approvedPoseIds, "point_right"),
    "POSE_ASSET_NO_ALPHA"
  );
  await expectPoseError(
    () => validatePoseAsset(transparentPngPath, approvedPoseIds, "unapproved_test_pose"),
    "POSE_ASSET_NOT_APPROVED"
  );

  const transparentDiagnostics = await validatePoseAsset(
    transparentPngPath,
    approvedPoseIds,
    "point_right"
  );
  assert.strictEqual(transparentDiagnostics.hasAlpha, true);
  assert(transparentDiagnostics.transparentPixelCount > 0);
  assert(transparentDiagnostics.visiblePixelCount > 0);

  const idlePose = await resolveYimmaPoseForScene({
    sceneIndex: 1,
    projectRoot: path.resolve(__dirname, "../.."),
  });
  assert.strictEqual(idlePose.poseId, "idle");
  assert.strictEqual(idlePose.assetId, "pose_idle_v1");
  assert.strictEqual(idlePose.relativePath, "assets/mascot/poses/mascot_pose_idle.png");
  assert.strictEqual(idlePose.diagnostics.detectedFormat, "png");
  assert.strictEqual(idlePose.diagnostics.hasTransparentPixels, true);
  assert.strictEqual(idlePose.diagnostics.productionEligible, true);

  const pointRightPose = await resolveYimmaPoseForScene({
    sceneIndex: 2,
    projectRoot: path.resolve(__dirname, "../.."),
  });
  assert.strictEqual(pointRightPose.poseId, "point_right");
  assert.strictEqual(pointRightPose.assetId, "pose_point_right_v1_var3");
  assert.strictEqual(
    pointRightPose.relativePath,
    "assets/mascot/poses/mascot_pose_point_right.png"
  );
  assert.strictEqual(pointRightPose.diagnostics.detectedFormat, "png");
  assert.strictEqual(pointRightPose.diagnostics.hasTransparentPixels, true);
  assert.strictEqual(pointRightPose.diagnostics.productionEligible, true);

  const brushHairPose = await resolveYimmaPoseForScene({
    sceneIndex: 3,
    projectRoot: path.resolve(__dirname, "../.."),
  });
  assert.strictEqual(brushHairPose.poseId, "brush_hair");
  assert.strictEqual(brushHairPose.assetId, "pose_brush_hair_v1");
  assert.strictEqual(
    brushHairPose.relativePath,
    "assets/mascot/poses/mascot_pose_brush_hair_v1.png"
  );
  assert.strictEqual(brushHairPose.diagnostics.detectedFormat, "png");
  assert.strictEqual(brushHairPose.diagnostics.hasTransparentPixels, true);
  assert.strictEqual(brushHairPose.diagnostics.productionEligible, true);
  assert.strictEqual(brushHairPose.diagnostics.preferred, true);

  const celebratePose = await resolveYimmaPoseForScene({
    sceneIndex: 6,
    projectRoot: path.resolve(__dirname, "../.."),
  });
  assert.strictEqual(celebratePose.poseId, "celebrate");
  assert.strictEqual(celebratePose.assetId, "pose_celebrate_v4");
  assert.strictEqual(
    celebratePose.relativePath,
    "assets/mascot/poses/mascot_pose_celebrate_v4.png"
  );
  assert.strictEqual(celebratePose.diagnostics.detectedFormat, "png");
  assert.strictEqual(celebratePose.diagnostics.hasTransparentPixels, true);
  assert.strictEqual(celebratePose.diagnostics.productionEligible, true);

  const lessonVisualSequence = await service.composeLessonVisualSequence({
    missionId: "mission_test_brush_hair",
    childId: pipelineResult.artifacts.developmentSnapshot.childId,
    skillId: "brush_hair",
    lessonPackage: originalLessonPackage,
    developmentSnapshot: pipelineResult.artifacts.developmentSnapshot,
    growthPlan: pipelineResult.artifacts.growthPlan,
  });

  assert.strictEqual(lessonVisualSequence.skillId, "brush_hair");
  assert.strictEqual(lessonVisualSequence.sceneCount, 6);
  assert.strictEqual(lessonVisualSequence.sceneAssets.length, 6);
  assert.strictEqual(lessonVisualSequence.status, "GENERATED");
  assert.strictEqual(lessonVisualSequence.error, undefined);
  assert.strictEqual(lessonVisualSequence.sceneDiagnostics.length, 6);
  assert.deepStrictEqual(
    lessonVisualSequence.sceneDiagnostics.map((entry) => entry.semanticPose),
    ["idle", "point_right", "brush_hair", "brush_hair", "point_right", "celebrate"]
  );
  assert.strictEqual(lessonVisualSequence.sceneDiagnostics[1].resolvedAssetId, "pose_point_right_v1_var3");
  assert.strictEqual(lessonVisualSequence.sceneDiagnostics[1].productionEligible, true);
  assert.strictEqual(lessonVisualSequence.sceneDiagnostics[0].resolvedAssetId, "pose_idle_v1");
  assert.strictEqual(lessonVisualSequence.sceneDiagnostics[0].productionEligible, true);
  assert.strictEqual(lessonVisualSequence.sceneDiagnostics[2].resolvedAssetId, "pose_brush_hair_v1");
  assert.strictEqual(lessonVisualSequence.sceneDiagnostics[2].productionEligible, true);
  assert.strictEqual(lessonVisualSequence.sceneDiagnostics[3].resolvedAssetId, "pose_brush_hair_v1");
  assert.strictEqual(lessonVisualSequence.sceneDiagnostics[3].productionEligible, true);
  assert.strictEqual(lessonVisualSequence.sceneDiagnostics[5].resolvedAssetId, "pose_celebrate_v4");
  assert.strictEqual(lessonVisualSequence.sceneDiagnostics[5].productionEligible, true);

  const fetchedSequence = service.getLessonVisualSequence(
    lessonVisualSequence.lessonProductionId
  );
  assert.strictEqual(fetchedSequence.status, "GENERATED");
  assert.strictEqual(fetchedSequence.sceneAssets.length, 6);

  const explanation = service.explainLessonProduction(lessonVisualSequence.lessonProductionId);
  assert.strictEqual(explanation.sceneOverview.length, 6);
  assert.deepStrictEqual(originalLessonPackage, originalLessonPackageSnapshot);
}

module.exports = {
  runLessonProductionTests,
};

if (require.main === module) {
  runLessonProductionTests()
    .then(() => {
      console.log("Lesson production tests PASS");
    })
    .catch((error) => {
      console.error("Lesson production tests FAIL");
      console.error(error instanceof Error ? error.stack || error.message : error);
      process.exit(1);
    });
}
