"use strict";

const assert = require("assert");
const path = require("path");
const { createStudioAssetRegistry } = require("../../lib/yimma-studio/asset-registry");
const {
  DIAGNOSTIC_CODES,
  createProductionSceneReferenceResolver,
  deriveNextSceneContinuityFromResolvedScene,
  explainProductionSceneReferenceResolution,
} = require("../../lib/production-scene-renderer");
const { clone } = require("./fixtures");
const {
  buildStudioAsset,
  buildControlledAssets,
  createControlledResolverOptions,
  buildBrushHairStudioRequest,
} = require("./studio-reference-fixtures");

function findDiagnostic(result, code, slot) {
  return result.diagnostics.find((entry) => entry.code === code && (!slot || entry.slot === slot));
}

function resolveControlled(request, assets) {
  const options = createControlledResolverOptions(assets);
  return createProductionSceneReferenceResolver(options).resolveProductionSceneReferences(request, options);
}

function assertBlockedWith(result, code, slot) {
  assert.strictEqual(result.ok, false);
  assert.strictEqual(result.referencePackage, null);
  assert(findDiagnostic(result, code, slot), `Expected ${code} for ${slot || "any slot"}: ${JSON.stringify(result.diagnostics, null, 2)}`);
}

function runProductionSceneReferenceResolverTests() {
  const scene3Request = buildBrushHairStudioRequest(3);
  const originalScene3 = clone(scene3Request);
  const success = resolveControlled(scene3Request);
  assert.strictEqual(success.ok, true, JSON.stringify(success.diagnostics, null, 2));
  assert.strictEqual(success.referencePackage.environment.assetId, "environment_bathroom_v1");
  assert.deepStrictEqual(scene3Request, originalScene3, "DRAFT resolution must not mutate input");

  const invalidEnvironmentAssets = buildControlledAssets().map((asset) =>
    asset.category === "environment" ? { ...asset, productionEligible: false } : asset
  );
  assertBlockedWith(resolveControlled(buildBrushHairStudioRequest(3), invalidEnvironmentAssets), DIAGNOSTIC_CODES.NOT_ELIGIBLE, "environment");

  assert.strictEqual(success.referencePackage.yimma.pose.assetId, "pose_brush_hair_v1");
  assert.strictEqual(success.referencePackage.yimma.pose.preferred, true);
  const poseDiagnostic = findDiagnostic(success, DIAGNOSTIC_CODES.RESOLVED, "yimma.pose");
  assert(poseDiagnostic.candidatesSearched.some((candidate) => candidate.assetId === "pose_brush_hair_v2" && candidate.preferred === false));

  const pointRightRequest = buildBrushHairStudioRequest(3);
  pointRightRequest.yimma.requiredPoseSemantic = "point_right";
  const pointRight = resolveControlled(pointRightRequest);
  assert.strictEqual(pointRight.ok, true);
  assert.strictEqual(pointRight.referencePackage.yimma.pose.assetId, "pose_point_right_v1");
  assert.notStrictEqual(pointRight.referencePackage.yimma.pose.repositoryRelativePath.endsWith("mascot_point_right.png"), true);

  const forcedNonPreferred = buildBrushHairStudioRequest(3);
  forcedNonPreferred.yimma.poseAssetId = "pose_brush_hair_v2";
  const nonPreferredResult = resolveControlled(forcedNonPreferred);
  assert.strictEqual(nonPreferredResult.ok, true);
  assert.strictEqual(nonPreferredResult.referencePackage.yimma.pose.assetId, "pose_brush_hair_v2");

  const ineligibleRequest = buildBrushHairStudioRequest(3);
  ineligibleRequest.scene.environmentAssetId = "environment_bathroom_alt_v1";
  const ineligibleAssets = buildControlledAssets().map((asset) =>
    asset.assetId === "environment_bathroom_alt_v1" ? { ...asset, productionEligible: false } : asset
  );
  assertBlockedWith(resolveControlled(ineligibleRequest, ineligibleAssets), DIAGNOSTIC_CODES.NOT_ELIGIBLE, "environment");

  const unusableRequest = buildBrushHairStudioRequest(3);
  unusableRequest.scene.environmentAssetId = "environment_bathroom_alt_v1";
  const unusableAssets = buildControlledAssets().map((asset) =>
    asset.assetId === "environment_bathroom_alt_v1" ? { ...asset, technicallyUsable: false, productionEligible: false } : asset
  );
  assertBlockedWith(resolveControlled(unusableRequest, unusableAssets), DIAGNOSTIC_CODES.NOT_TECHNICALLY_USABLE, "environment");

  const unapprovedRequest = buildBrushHairStudioRequest(3);
  unapprovedRequest.scene.environmentAssetId = "environment_bathroom_alt_v1";
  const unapprovedAssets = buildControlledAssets().map((asset) =>
    asset.assetId === "environment_bathroom_alt_v1" ? { ...asset, editoriallyApproved: false, productionEligible: false } : asset
  );
  assertBlockedWith(resolveControlled(unapprovedRequest, unapprovedAssets), DIAGNOSTIC_CODES.NOT_APPROVED, "environment");

  const categoryMismatch = buildBrushHairStudioRequest(3);
  categoryMismatch.scene.environmentAssetId = "object_hair_brush_v1";
  assertBlockedWith(resolveControlled(categoryMismatch), DIAGNOSTIC_CODES.CATEGORY_MISMATCH, "environment");

  const wrongCharacter = buildBrushHairStudioRequest(3);
  wrongCharacter.yimma.poseAssetId = "pose_brush_hair_wrong_character_v1";
  assertBlockedWith(resolveControlled(wrongCharacter), DIAGNOSTIC_CODES.CHARACTER_MISMATCH, "yimma.pose");

  const duplicate = buildBrushHairStudioRequest(3);
  duplicate.objects.push({ ...clone(duplicate.objects[0]), objectInstanceId: "hairbrush_duplicate" });
  duplicate.continuity.objects.push({ ...clone(duplicate.continuity.objects[0]), continuityId: "hairbrush_duplicate_continuity" });
  assertBlockedWith(resolveControlled(duplicate), DIAGNOSTIC_CODES.DUPLICATE_CONFLICT, "objects[1]");

  const optionalCompanion = buildBrushHairStudioRequest(3);
  optionalCompanion.companion = null;
  const optionalCompanionResult = resolveControlled(optionalCompanion);
  assert.strictEqual(optionalCompanionResult.ok, true);
  assert.strictEqual(optionalCompanionResult.referencePackage.companion, null);

  const requiredCompanion = buildBrushHairStudioRequest(3);
  requiredCompanion.companion = {
    semanticName: "missing_companion",
    companionId: "missing",
    required: true,
    assetId: null,
    reference: null,
  };
  assertBlockedWith(resolveControlled(requiredCompanion), DIAGNOSTIC_CODES.NOT_FOUND, "companion");

  const firstResolved = resolveControlled(buildBrushHairStudioRequest(3));
  assert.strictEqual(firstResolved.ok, true);
  const verifiedResolved = resolveControlled(firstResolved.resolvedRequest);
  assert.strictEqual(verifiedResolved.ok, true, JSON.stringify(verifiedResolved.diagnostics, null, 2));

  const stale = clone(firstResolved.resolvedRequest);
  stale.scene.environmentAssetId = "environment_removed_v1";
  stale.scene.environmentReference.assetId = "environment_removed_v1";
  assertBlockedWith(resolveControlled(stale), DIAGNOSTIC_CODES.STALE, "environment");

  const hashMismatch = clone(firstResolved.resolvedRequest);
  hashMismatch.scene.environmentReference.sha256 = "f".repeat(64);
  assertBlockedWith(resolveControlled(hashMismatch), DIAGNOSTIC_CODES.HASH_MISMATCH, "environment");

  const deterministicA = createProductionSceneReferenceResolver(createControlledResolverOptions()).resolveProductionSceneReferences(
    buildBrushHairStudioRequest(3),
    { now: "2026-08-08T05:00:01.000Z" }
  );
  const deterministicB = createProductionSceneReferenceResolver(createControlledResolverOptions()).resolveProductionSceneReferences(
    buildBrushHairStudioRequest(3),
    { now: "2030-01-01T00:00:00.000Z" }
  );
  assert.strictEqual(deterministicA.referencePackage.packageSha256, deterministicB.referencePackage.packageSha256);
  assert.strictEqual(deterministicA.referencePackage.referencePackageId, deterministicB.referencePackage.referencePackageId);

  const ordered = buildBrushHairStudioRequest(3);
  ordered.objects.push({
    objectInstanceId: "towel",
    semanticName: "towel",
    assetId: null,
    reference: null,
    role: "CONTEXT_OBJECT",
    required: true,
    interactionType: "context_only",
    handContactRequired: false,
    headContactRequired: false,
    targetBodyRegion: null,
    relativePlacementIntent: "folded on counter",
    scaleIntent: "natural towel scale",
    continuityId: "towel_continuity_v1",
    duplicatePolicy: "FORBID",
  });
  ordered.continuity.objects.push({
    continuityId: "towel_continuity_v1",
    assetId: "unresolved_towel",
    appearanceFingerprint: "towel_v1",
    scaleClass: "counter_object",
    handedness: "neutral",
    lastKnownState: "folded_on_counter",
  });
  ordered.scene.environmentObjectPolicy.separatelyRenderedObjects.push("towel");
  const orderedResult = resolveControlled(ordered);
  assert.strictEqual(orderedResult.ok, true, JSON.stringify(orderedResult.diagnostics, null, 2));
  assert.deepStrictEqual(orderedResult.referencePackage.objects.map((reference) => reference.assetId), ["object_hair_brush_v1", "object_towel_v1"]);

  const scene4Request = deriveNextSceneContinuityFromResolvedScene(buildBrushHairStudioRequest(4), success);
  const scene4 = resolveControlled(scene4Request);
  assert.strictEqual(scene4.ok, true, JSON.stringify(scene4.diagnostics, null, 2));
  assert.strictEqual(scene4.resolvedRequest.learner.learnerContinuityId, success.resolvedRequest.learner.learnerContinuityId);
  assert.strictEqual(scene4.resolvedRequest.objects[0].continuityId, success.resolvedRequest.objects[0].continuityId);
  assert.strictEqual(scene4.resolvedRequest.teachingAction.phase, "MOVE");
  assert.strictEqual(scene4.resolvedRequest.objects[0].continuityId, success.resolvedRequest.objects[0].continuityId);
  assert.strictEqual(scene4.resolvedRequest.objects[0].assetId, success.resolvedRequest.objects[0].assetId);
  assert.strictEqual(scene4.resolvedRequest.continuity.previousScene.continuityEvidence.objectBindings[0].assetId, success.resolvedRequest.objects[0].assetId);

  const stalePreviousBinding = clone(scene4Request);
  stalePreviousBinding.continuity.previousScene.continuityEvidence.objectBindings[0].assetId = "object_hair_brush_stale_v0";
  const stalePreviousResult = resolveControlled(stalePreviousBinding);
  assertBlockedWith(stalePreviousResult, DIAGNOSTIC_CODES.PACKAGE_INVALID, "request");
  assert(findDiagnostic(stalePreviousResult, DIAGNOSTIC_CODES.PACKAGE_INVALID, "request").message.includes("OBJECT_ASSET_CONTINUITY_DRIFT"));

  const alternatePreferredAssets = buildControlledAssets().map((asset) => {
    if (asset.assetId === "object_hair_brush_v1") return { ...asset, preferred: false };
    return asset;
  });
  alternatePreferredAssets.push(buildStudioAsset({
    assetId: "object_hair_brush_v3",
    category: "object",
    semanticName: "hair_brush",
    aliases: ["hairbrush"],
    version: 3,
    preferred: true,
    shaCharacter: "0",
  }));
  const alternateOptions = createControlledResolverOptions(alternatePreferredAssets);
  const alternateResolver = createProductionSceneReferenceResolver(alternateOptions);
  const alternateScene3 = alternateResolver.resolveProductionSceneReferences(buildBrushHairStudioRequest(3), alternateOptions);
  assert.strictEqual(alternateScene3.ok, true, JSON.stringify(alternateScene3.diagnostics, null, 2));
  assert.strictEqual(alternateScene3.resolvedRequest.objects[0].assetId, "object_hair_brush_v3");
  const alternateScene4Request = deriveNextSceneContinuityFromResolvedScene(buildBrushHairStudioRequest(4), alternateScene3);
  const alternateScene4 = alternateResolver.resolveProductionSceneReferences(alternateScene4Request, alternateOptions);
  assert.strictEqual(alternateScene4.ok, true, JSON.stringify(alternateScene4.diagnostics, null, 2));
  assert.strictEqual(alternateScene4.resolvedRequest.objects[0].assetId, "object_hair_brush_v3");
  assert.strictEqual(alternateScene4.resolvedRequest.continuity.previousScene.continuityEvidence.objectBindings[0].assetId, "object_hair_brush_v3");

  const projectRoot = path.resolve(__dirname, "..", "..");
  const realResolver = createProductionSceneReferenceResolver({
    projectRoot,
    assetRegistry: createStudioAssetRegistry({ projectRoot }),
  });
  const realScene3 = realResolver.resolveProductionSceneReferences(buildBrushHairStudioRequest(3));
  const realScene4Request = deriveNextSceneContinuityFromResolvedScene(buildBrushHairStudioRequest(4), realScene3);
  const realScene4 = realResolver.resolveProductionSceneReferences(realScene4Request);
  assert(findDiagnostic(realScene3, DIAGNOSTIC_CODES.RESOLVED, "learner.canonicalReferences"));
  assert(findDiagnostic(realScene4, DIAGNOSTIC_CODES.RESOLVED, "learner.canonicalReferences"));
  assert.strictEqual(findDiagnostic(realScene3, DIAGNOSTIC_CODES.RESOLVED, "learner.canonicalReferences").assetId, "learner_generic_stylized_child_v1");
  assert.strictEqual(findDiagnostic(realScene4, DIAGNOSTIC_CODES.RESOLVED, "learner.canonicalReferences").assetId, "learner_generic_stylized_child_v1");
  assert.strictEqual(realScene3.ok, true, JSON.stringify(realScene3.diagnostics, null, 2));
  assert.strictEqual(realScene3.referencePackage.learner.poseReferences[0].assetId, "learner_pose_brush_hair_start_v1");
  assert.strictEqual(realScene4.ok, true, JSON.stringify(realScene4.diagnostics, null, 2));
  assert.strictEqual(realScene4.referencePackage.learner.poseReferences[0].assetId, "learner_pose_brush_hair_downward_v1");
  assert(findDiagnostic(realScene3, DIAGNOSTIC_CODES.RESOLVED, "yimma.pose"));
  assert(findDiagnostic(realScene4, DIAGNOSTIC_CODES.RESOLVED, "yimma.pose"));
  const expectedRealPoses = {
    idle: "pose_idle_v1",
    point_right: "pose_point_right_v1_var3",
    brush_hair: "pose_brush_hair_v1",
    celebrate: "pose_celebrate_v4",
  };
  for (const [semanticPose, expectedAssetId] of Object.entries(expectedRealPoses)) {
    const poseRequest = buildBrushHairStudioRequest(3);
    poseRequest.yimma.requiredPoseSemantic = semanticPose;
    const poseResult = realResolver.resolveProductionSceneReferences(poseRequest);
    const resolvedPose = findDiagnostic(poseResult, DIAGNOSTIC_CODES.RESOLVED, "yimma.pose");
    assert(resolvedPose, `Expected real Studio resolution for ${semanticPose}`);
    assert.strictEqual(resolvedPose.assetId, expectedAssetId);
  }

  const serialized = JSON.stringify(success.referencePackage);
  assert.strictEqual(/[A-Z]:\\|\/Users\/|\/home\/|file:\/\//.test(serialized), false);
  assert.strictEqual(/"(provider|providerId|providerProfileId|model|prompt|apiKey|endpoint|credentials|providerPayload)"\s*:/.test(serialized), false);

  const explanation = explainProductionSceneReferenceResolution(realScene3);
  assert.strictEqual(explanation.resolutionStatus, "READY");
  assert.strictEqual(explanation.requestId, "scene_render_request_brush_hair_3");
  assert.strictEqual(explanation.renderable, true);
  assert.deepStrictEqual(explanation.missingRequiredSlots, []);
  const scene4Explanation = explainProductionSceneReferenceResolution(realScene4);
  assert.strictEqual(scene4Explanation.resolutionStatus, "READY");
  assert.strictEqual(scene4Explanation.renderable, true);
  assert.deepStrictEqual(scene4Explanation.missingRequiredSlots, []);
}

module.exports = { runProductionSceneReferenceResolverTests };
