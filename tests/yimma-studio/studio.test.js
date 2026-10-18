"use strict";
/* global __dirname */

const assert = require("assert");
const fs = require("fs");
const path = require("path");
const { createStudioAssetRegistry } = require("../../lib/yimma-studio/asset-registry");
const { createStudioAssetQueryService } = require("../../lib/yimma-studio/asset-query");
const { createStudioLessonComposer } = require("../../lib/yimma-studio/lesson-composer");
const { createYimmaStudioService } = require("../../lib/yimma-studio/studioService");

function runYimmaStudioTests() {
  const projectRoot = path.resolve(__dirname, "..", "..");
  const assetRegistry = createStudioAssetRegistry({ projectRoot });
  assetRegistry.validateRegistry();

  const assetQueryService = createStudioAssetQueryService({ assetRegistry });
  const lessonComposer = createStudioLessonComposer();

  {
    const registry = assetRegistry.loadRegistry();
    assert(Array.isArray(registry.assets));
    assert(registry.assets.length > 0);
    assert.strictEqual(
      registry.assets.filter((asset) => !fs.existsSync(path.resolve(projectRoot, asset.path))).length,
      0,
      "Studio registry must not retain stale or missing asset paths"
    );
  }

  {
    const sheet = assetRegistry.getAssetById("canonical_yimma_canonical_identity_sheet_v1");
    assert.strictEqual(sheet.path, "assets/mascot/canonical/yimma_canonical_identity_sheet_v1.png");
    assert.strictEqual(sheet.sha256, "03844f1a1142ab0e3fc488728d9c03b879b4f88a705c80ea9eda6d2d335470c7");
    assert.strictEqual(sheet.providerRole, "CANONICAL_IDENTITY_SHEET");
    assert.strictEqual(sheet.editoriallyApproved, true);
    assert.strictEqual(sheet.technicallyUsable, true);
    assert.strictEqual(sheet.productionEligible, true);
    assert.strictEqual(sheet.preferred, true);
    assert.strictEqual(sheet.approvalBasis, "PRODUCT_OWNER_HUMAN_VISUAL_REVIEW");
    const manifest = JSON.parse(fs.readFileSync(path.resolve(projectRoot, sheet.sourceManifest), "utf8"));
    assert.strictEqual(manifest.outputSha256, sheet.sha256);
    assert.strictEqual(manifest.productionApproved, true);
    assert.strictEqual(manifest.reviewStatus, "approved");
    assert.deepStrictEqual(
      manifest.sources.map((source) => source.studioAssetId),
      sheet.sourceAssetIds
    );
    assert.deepStrictEqual(
      manifest.sources.map((source) => source.sourceSha256),
      sheet.sourceAssetSha256s
    );
  }

  {
    const referenceAssets = assetRegistry.listAssets({ category: "reference", characterId: "yimma" });
    assert.strictEqual(referenceAssets.length, 29);
    assert.strictEqual(referenceAssets.every((asset) => asset.editoriallyApproved === true), true);
    assert.strictEqual(referenceAssets.every((asset) => asset.preferred === false), true);
    const technicallyUsable = referenceAssets.filter((asset) => asset.technicallyUsable === true);
    assert(technicallyUsable.length > 0);
    assert.strictEqual(technicallyUsable.every((asset) => asset.productionEligible === true), true);
    assert.strictEqual(
      referenceAssets.filter((asset) => asset.technicallyUsable !== true).every((asset) => asset.productionEligible === false),
      true,
      "Editorial approval must not weaken technical eligibility"
    );
  }

  {
    const pointRightAssets = assetQueryService.queryAssets({
      category: "pose",
      semanticName: "point_right",
      characterId: "yimma",
      approvedOnly: true,
      productionReadyOnly: true,
      preferPreferredVersion: true,
      exactSemanticNameOnly: true,
    });
    assert(pointRightAssets.length > 0);
    assert.strictEqual(pointRightAssets[0].assetId.startsWith("pose_point_right_v1"), true);
  }

  {
    const lesson = lessonComposer.composeLesson({
      lessonId: "brush_hair_basic",
      intent: "teach_brush_hair",
      title: "Brush Your Hair",
      learnerProfile: {
        supportLevel: "moderate",
        languageLevel: "simple",
        sensoryPreference: "calm",
        repetitionLevel: "high",
      },
      outputIntent: "training_video",
    });
    assert.strictEqual(lesson.scenes.length, 10);
    assert.strictEqual(lesson.scenes[0].sceneId, "scene_01_intro");
    assert.strictEqual(
      JSON.stringify(lesson).includes(".png"),
      false,
      "Lesson composer must not depend on asset filenames"
    );
  }

  {
    const studio = createYimmaStudioService({ projectRoot, assetRegistry });
    const resultA = studio.buildTrainingLesson({
      lessonId: "brush_hair_basic",
      intent: "teach_brush_hair",
      title: "Brush Your Hair",
      learnerProfile: {
        supportLevel: "moderate",
        languageLevel: "simple",
        sensoryPreference: "calm",
        repetitionLevel: "high",
      },
      outputIntent: "training_video",
    });
    const resultB = studio.buildTrainingLesson({
      lessonId: "brush_hair_basic",
      intent: "teach_brush_hair",
      title: "Brush Your Hair",
      learnerProfile: {
        supportLevel: "moderate",
        languageLevel: "simple",
        sensoryPreference: "calm",
        repetitionLevel: "high",
      },
      outputIntent: "training_video",
    });
    assert.strictEqual(resultA.lessonPlan.scenes.length, 10);
    assert.strictEqual(resultA.resolvedLesson.scenes.length, 10);
    assert.strictEqual(resultA.renderManifest.scenes.length, 10);
    assert.deepStrictEqual(
      resultA.lessonPlan.scenes.map((scene) => scene.sceneId),
      resultB.lessonPlan.scenes.map((scene) => scene.sceneId)
    );
    assert.strictEqual(resultA.renderer.dryRunReport.rendererMode, "dry_run");
    assert.strictEqual(typeof resultA.productionStatus.status, "string");
  }
}

module.exports = {
  runYimmaStudioTests,
};

if (require.main === module) {
  try {
    runYimmaStudioTests();
    console.log("Yimma Studio tests PASS");
  } catch (error) {
    console.error("Yimma Studio tests FAIL");
    console.error(error instanceof Error ? error.stack || error.message : error);
    process.exit(1);
  }
}
