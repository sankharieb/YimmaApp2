"use strict";

const assert = require("assert");
const fs = require("fs");
const path = require("path");
const {
  buildBrushHairAssetReadinessReport,
  buildBrushHairAssetRemediationQueue,
  createProductionSceneReferenceResolver,
  deriveNextSceneContinuityFromResolvedScene,
} = require("../../lib/production-scene-renderer");
const {
  isLearnerAssetProductionEligible,
  validateLearnerAssetSafety,
  validateLearnerReferencePack,
} = require("../../lib/yimma-studio/learner-reference-pack");
const { _internal: registryBuilder } = require("../../scripts/build-yimma-asset-registry");
const {
  buildControlledAssets,
  buildStudioAsset,
  buildBrushHairStudioRequest,
  createControlledResolverOptions,
} = require("./studio-reference-fixtures");

function runLearnerReferenceReadinessTests() {
  assert.strictEqual(registryBuilder.classifyCategory("assets/learners/generic-stylized-child/canonical/learner_generic_stylized_child_v1.png"), "learner");
  assert.strictEqual(registryBuilder.classifyCategory("assets/learners/generic-stylized-child/poses/learner_pose_brush_hair_start_v1.png"), "learner_pose");
  assert.strictEqual(registryBuilder.classifyCategory("assets/learners/generic-stylized-child/expressions/learner_expression_calm_v1.png"), "learner_expression");
  assert.strictEqual(registryBuilder.semanticFromFilename("assets/learners/generic-stylized-child/canonical/learner_generic_stylized_child_v1.png", "learner"), "generic_stylized_child");
  assert.strictEqual(registryBuilder.semanticFromFilename("assets/learners/generic-stylized-child/poses/learner_pose_brush_hair_downward_v1.png", "learner_pose"), "brush_hair_downward");

  const pack = JSON.parse(fs.readFileSync(path.join(__dirname, "..", "..", "data", "yimma-studio", "generic_stylized_child_reference_pack_v1.json"), "utf8"));
  assert.strictEqual(validateLearnerReferencePack(pack).valid, true);
  assert.strictEqual(pack.representsRealPerson, false);
  const canonicalSlot = pack.referenceSlots.find((slot) => slot.category === "learner");
  assert.strictEqual(canonicalSlot.status, "APPROVED_PRODUCTION_ELIGIBLE");
  assert.strictEqual(canonicalSlot.assetId, "learner_generic_stylized_child_v1");
  const startPoseSlot = pack.referenceSlots.find((slot) => slot.semanticName === "brush_hair_start");
  const downwardPoseSlot = pack.referenceSlots.find((slot) => slot.semanticName === "brush_hair_downward");
  assert.strictEqual(startPoseSlot.status, "APPROVED_PRODUCTION_ELIGIBLE");
  assert.strictEqual(startPoseSlot.assetId, "learner_pose_brush_hair_start_v1");
  assert.strictEqual(downwardPoseSlot.status, "APPROVED_PRODUCTION_ELIGIBLE");
  assert.strictEqual(downwardPoseSlot.assetId, "learner_pose_brush_hair_downward_v1");

  const scene3Request = buildBrushHairStudioRequest(3);
  const validResolver = createProductionSceneReferenceResolver(createControlledResolverOptions());
  const scene3Resolution = validResolver.resolveProductionSceneReferences(scene3Request);
  assert.strictEqual(scene3Resolution.ok, true);
  assert.strictEqual(scene3Resolution.referencePackage.learner.canonicalReferences[0].category, "learner");
  assert.strictEqual(scene3Resolution.referencePackage.learner.canonicalReferences[0].semanticName, "generic_stylized_child");
  assert.strictEqual(scene3Resolution.referencePackage.learner.poseReferences[0].semanticName, "brush_hair_start");

  const scene4Request = deriveNextSceneContinuityFromResolvedScene(buildBrushHairStudioRequest(4), scene3Resolution);
  const scene4Resolution = validResolver.resolveProductionSceneReferences(scene4Request);
  assert.strictEqual(scene4Resolution.ok, true);
  assert.strictEqual(scene4Resolution.referencePackage.learner.poseReferences[0].semanticName, "brush_hair_downward");

  const noLearnerCanonical = buildControlledAssets().filter((asset) => asset.category !== "learner");
  noLearnerCanonical.push(buildStudioAsset({
    assetId: "yimma_character_generic_child_invalid_v1",
    category: "character",
    semanticName: "generic_stylized_child",
    characterId: "yimma",
  }));
  const wrongCharacterResolver = createProductionSceneReferenceResolver(createControlledResolverOptions(noLearnerCanonical));
  const wrongCharacterResult = wrongCharacterResolver.resolveProductionSceneReferences(scene3Request);
  assert.strictEqual(wrongCharacterResult.ok, false);
  assert.ok(wrongCharacterResult.diagnostics.some((entry) => entry.slot === "learner.canonicalReferences" && entry.code === "PRODUCTION_LEARNER_REFERENCE_NOT_AVAILABLE"));

  const privateAssets = buildControlledAssets().map((asset) => asset.category === "learner" ? {
    ...asset,
    provenanceType: "PRIVATE_CHILD_PHOTO",
    privacyClassification: "PERSONAL_BIOMETRIC",
    representsRealPerson: true,
    privateSource: true,
    productionEligible: true,
  } : asset);
  const privateLearner = privateAssets.find((asset) => asset.category === "learner");
  assert.strictEqual(validateLearnerAssetSafety(privateLearner).valid, false);
  const privateResolver = createProductionSceneReferenceResolver(createControlledResolverOptions(privateAssets));
  const privateResult = privateResolver.resolveProductionSceneReferences(scene3Request);
  assert.strictEqual(privateResult.ok, false);
  assert.ok(privateResult.diagnostics.some((entry) => entry.code === "PRODUCTION_LEARNER_REFERENCE_NOT_AVAILABLE"));

  const blockedLearner = buildStudioAsset({
    assetId: "learner_generic_stylized_child_blocked_v1",
    category: "learner",
    semanticName: "generic_stylized_child",
    technicallyUsable: true,
    editoriallyApproved: false,
    approved: false,
    productionEligible: false,
  });
  assert.strictEqual(isLearnerAssetProductionEligible(blockedLearner), false);
  assert.strictEqual(isLearnerAssetProductionEligible({ ...blockedLearner, editoriallyApproved: true, productionEligible: false }), false);
  assert.strictEqual(isLearnerAssetProductionEligible({ ...blockedLearner, editoriallyApproved: true, productionEligible: true }), true);

  const registry = JSON.parse(fs.readFileSync(path.join(__dirname, "..", "..", "assets", "yimma-studio", "asset-registry.json"), "utf8"));
  const reportA = buildBrushHairAssetReadinessReport(registry);
  const reportB = buildBrushHairAssetReadinessReport(JSON.parse(JSON.stringify(registry)));
  assert.deepStrictEqual(reportA, reportB, "readiness report must be deterministic for a registry snapshot");
  assert.deepStrictEqual(buildBrushHairAssetRemediationQueue(reportA), buildBrushHairAssetRemediationQueue(reportB));
  assert.strictEqual(reportA.sceneReadiness.find((entry) => entry.sceneIndex === 3).status, "READY");
  assert.strictEqual(reportA.sceneReadiness.find((entry) => entry.sceneIndex === 4).status, "READY");
  const realCanonicalLearner = reportA.requiredReferenceGroups.find((entry) => entry.groupId === "generic_learner_canonical");
  assert.strictEqual(realCanonicalLearner.status, "READY");
  assert.strictEqual(realCanonicalLearner.selectedCandidate.assetId, "learner_generic_stylized_child_v1");
  const realStartPose = reportA.requiredReferenceGroups.find((entry) => entry.groupId === "learner_brush_hair_start");
  assert.strictEqual(realStartPose.status, "READY");
  assert.strictEqual(realStartPose.selectedCandidate.assetId, "learner_pose_brush_hair_start_v1");
  const realDownwardPose = reportA.requiredReferenceGroups.find((entry) => entry.groupId === "learner_brush_hair_downward");
  assert.strictEqual(realDownwardPose.status, "READY");
  assert.strictEqual(realDownwardPose.selectedCandidate.assetId, "learner_pose_brush_hair_downward_v1");

  const readinessSource = fs.readFileSync(path.join(__dirname, "..", "..", "lib", "production-scene-renderer", "brushHairAssetReadiness.js"), "utf8");
  const buildSource = fs.readFileSync(path.join(__dirname, "..", "..", "scripts", "build-brush-hair-asset-readiness-report.js"), "utf8");
  const combined = `${readinessSource}\n${buildSource}`;
  assert.strictEqual(combined.includes("provider-manager"), false);
  assert.strictEqual(combined.includes("provider-adapters"), false);
  assert.strictEqual(combined.includes("sceneCompositor"), false);
  assert.strictEqual(combined.includes("lessonProductionService"), false);
  assert.strictEqual(combined.includes("app/caregiver"), false);
}

module.exports = { runLearnerReferenceReadinessTests };
