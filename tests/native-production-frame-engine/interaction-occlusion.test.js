"use strict";

const assert = require("assert");
const fs = require("fs");
const path = require("path");
const {
  validateInteractionOcclusionMetadata,
  validateInteractionOcclusionContract,
  deriveInteractionOcclusionRelationships,
  resolveGripLayers,
  resolveInteractionOcclusion,
  buildOcclusionAwareLayerPlan,
  prepareInteractionOcclusion,
  stableHash,
  sha256File,
} = require("../../lib/native-production-frame-engine");

const ROOT = path.resolve(__dirname, "../..");
const read = (relativePath) => JSON.parse(fs.readFileSync(path.join(ROOT, relativePath), "utf8"));

async function runInteractionOcclusionTests() {
  let assertionCount = 0;
  const check = (value, message) => { assertionCount += 1; assert.ok(value, message); };
  const equal = (actual, expected, message) => { assertionCount += 1; assert.strictEqual(actual, expected, message); };
  const actorReference = { assetId: "actor_asset", sha256: "a".repeat(64) };
  const validMetadata = {
    contractName: "AssetInteractionOcclusionMetadata",
    schemaVersion: "1.0.0",
    metadataVersion: "fixture_v1",
    assetId: actorReference.assetId,
    assetSha256: actorReference.sha256,
    decompositionAssessment: { status: "AVAILABLE", actorRegion: "RIGHT_HAND" },
    baseLayer: { layerRole: "CHARACTER_BASE", layerPath: "fixture/base.png", layerSha256: "b".repeat(64) },
    regions: [
      { regionId: "handle_channel", assetId: actorReference.assetId, semanticRegion: "EMPTY_HANDLE_CHANNEL", layerRole: "EXTERNAL_OBJECT", normalizedBounds: { x: 0.47, y: 0.4, width: 0.08, height: 0.2 }, pixelSourcePolicy: "REUSE_SOURCE_PIXELS_ONLY" },
      { regionId: "hand_back", assetId: actorReference.assetId, semanticRegion: "RIGHT_HAND", layerRole: "HAND_BACK", normalizedBounds: { x: 0.4, y: 0.4, width: 0.2, height: 0.2 }, layerPath: "fixture/back.png", layerSha256: "c".repeat(64), pixelSourcePolicy: "REUSE_SOURCE_PIXELS_ONLY" },
      { regionId: "hand_front", assetId: actorReference.assetId, semanticRegion: "RIGHT_HAND_FRONT", layerRole: "HAND_FRONT", normalizedBounds: { x: 0.45, y: 0.45, width: 0.1, height: 0.1 }, layerPath: "fixture/front.png", layerSha256: "d".repeat(64), pixelSourcePolicy: "REUSE_SOURCE_PIXELS_ONLY" },
    ],
    syntheticAnatomyCreated: false,
  };
  const objectBounds = { x: 0.48, y: 0.42, width: 0.04, height: 0.2 };
  check(validateInteractionOcclusionMetadata(validMetadata, actorReference).valid, "valid source-pixel decomposition metadata");
  const grip = resolveGripLayers({ metadata: validMetadata, actorReference, actorRegion: "RIGHT_HAND", objectBounds, objectVisibleFraction: 0.8, minimumVisibleFraction: 0.35, requiresPartialObjectOcclusion: true });
  equal(grip.status, "READY", "valid grip decomposition ready");
  check(grip.objectIntersectsGripRegion, "object intersects grip region");
  check(grip.objectPartiallyOccluded, "object partially occluded by foreground region");
  check(grip.visibleGripEvidence, "machine grip evidence present");
  check(grip.sourcePixelReuseOnly, "only existing source pixels reused");

  const holdAction = { objectRelationships: [{ relationshipId: "hold", actorParticipantId: "actor", actorBodyPart: "right_hand", objectId: "object", objectRegion: "handle", relationshipType: "ATTACHED_TO_ACTOR" }] };
  const holdResolution = resolveInteractionOcclusion({ teachingAction: holdAction, metadata: validMetadata, actorReference, objectBounds, objectVisibleFraction: 0.8, minimumVisibleFraction: 0.35 });
  equal(holdResolution.status, "READY", "HAND HOLDS OBJECT resolves generically");
  const plan = buildOcclusionAwareLayerPlan(holdResolution.resolutions[0]);
  equal(plan.status, "READY", "occlusion layer plan ready");
  equal(plan.layers.map((entry) => entry.layerRole).join("|"), "CHARACTER_BASE|HAND_BACK|EXTERNAL_OBJECT|HAND_FRONT", "grip layer order exact");
  check(plan.syntheticPixelsCreated === false && plan.anatomyModified === false, "layer plan creates no anatomy");

  const noFront = { ...validMetadata, regions: validMetadata.regions.filter((region) => region.layerRole !== "HAND_FRONT") };
  check(resolveGripLayers({ metadata: noFront, actorReference, actorRegion: "RIGHT_HAND", objectBounds, requiresPartialObjectOcclusion: true }).blockerCodes.includes("HAND_FRONT_REGION_MISSING"), "missing front region fails closed");
  const noBack = { ...validMetadata, regions: validMetadata.regions.filter((region) => region.layerRole !== "HAND_BACK") };
  check(resolveGripLayers({ metadata: noBack, actorReference, actorRegion: "RIGHT_HAND", objectBounds, requiresPartialObjectOcclusion: true }).blockerCodes.includes("HAND_BACK_REGION_MISSING"), "missing back region fails closed");
  check(validateInteractionOcclusionMetadata({ ...validMetadata, assetSha256: "b".repeat(64) }, actorReference).errors.includes("OCCLUSION_METADATA_ASSET_HASH_MISMATCH"), "stale source hash fails closed");
  check(resolveGripLayers({ metadata: validMetadata, actorReference, actorRegion: "RIGHT_HAND", objectBounds: { x: 0.8, y: 0.8, width: 0.05, height: 0.05 }, requiresPartialObjectOcclusion: true }).blockerCodes.includes("OBJECT_GRIP_INTERSECTION_MISSING"), "impossible intersection fails");
  check(resolveGripLayers({ metadata: validMetadata, actorReference, actorRegion: "RIGHT_HAND", objectBounds: { x: 0.4, y: 0.4, width: 0.03, height: 0.03 }, requiresPartialObjectOcclusion: true }).blockerCodes.includes("REQUIRED_PARTIAL_OCCLUSION_MISSING"), "required occlusion cannot be omitted");
  check(resolveGripLayers({ metadata: validMetadata, actorReference, actorRegion: "RIGHT_HAND", objectBounds, objectVisibleFraction: 0, minimumVisibleFraction: 0.35, requiresPartialObjectOcclusion: true }).blockerCodes.includes("OBJECT_VISIBILITY_INSUFFICIENT"), "fully hidden object fails");
  const badOrder = { ...holdResolution.relationships[0], layering: ["CHARACTER_BASE", "HAND_BACK", "HAND_FRONT", "EXTERNAL_OBJECT"] };
  check(validateInteractionOcclusionContract(badOrder).errors.includes("OCCLUSION_LAYER_ORDER_INVALID"), "invalid layer order fails");
  check(validateInteractionOcclusionMetadata({ ...validMetadata, syntheticAnatomyCreated: true }, actorReference).errors.includes("SYNTHETIC_ANATOMY_PROHIBITED"), "synthetic anatomy prohibited");

  const insertionAction = { objectRelationships: [{ relationshipId: "insert", actorParticipantId: "actor", actorBodyPart: "foot", objectId: "opening", objectRegion: "opening", relationshipType: "INSERTS_INTO" }] };
  const insertion = deriveInteractionOcclusionRelationships(insertionAction)[0];
  equal(insertion.layering.join("|"), "CHARACTER_BASE|BODY_BACK|EXTERNAL_OBJECT|BODY_FRONT", "FOOT ENTERS OPENING uses body sublayers");
  check(validateInteractionOcclusionContract(insertion).valid, "generic insertion contract validates");
  const front = { ...holdResolution.relationships[0], relationship: "OBJECT_IN_FRONT", requiresPartialObjectOcclusion: false, layering: ["CHARACTER_BASE", "EXTERNAL_OBJECT"] };
  const behind = { ...holdResolution.relationships[0], relationship: "OBJECT_BEHIND", requiresPartialObjectOcclusion: false, layering: ["EXTERNAL_OBJECT", "CHARACTER_BASE"] };
  check(validateInteractionOcclusionContract(front).valid, "OBJECT IN FRONT OF CHARACTER validates");
  check(validateInteractionOcclusionContract(behind).valid, "OBJECT BEHIND CHARACTER validates");
  equal(stableHash(holdResolution), stableHash(resolveInteractionOcclusion({ teachingAction: holdAction, metadata: validMetadata, actorReference, objectBounds, objectVisibleFraction: 0.8, minimumVisibleFraction: 0.35 })), "occlusion resolution deterministic");

  const request = read("data/native-production-frame-engine/brush_hair_scene_03.v4.json");
  const sceneRequest = read(request.contracts.sceneRequest);
  const teachingAction = read(request.contracts.teachingAction);
  const geometryPreflight = read("data/native-production-frame-engine/scene_03_semantic_geometry_preflight_v1.json");
  const stored = read("data/native-production-frame-engine/scene_03_interaction_occlusion_preflight_v1.json");
  const actual = prepareInteractionOcclusion({ root: ROOT, frameRequest: request, sceneRequest, teachingAction, geometryPreflight });
  const integrity = read("data/character-interaction-primitives/learner_right_hand_grip_ready_near_head_v1.layer-integrity.json");
  equal(integrity.status, "PASS", "source-pixel layer integrity passes");
  equal(integrity.pixelDifferenceCount, 0, "layer recomposition has zero differing pixels");
  check(integrity.exactVisiblePixelRecomposition, "layers exactly recompose the approved primitive");
  check(integrity.emptyHandleChannel.valid && integrity.emptyHandleChannel.transparentFraction >= 0.9, "empty handle channel passes transparency gate");
  for (const layer of Object.values(integrity.layers)) {
    check(fs.existsSync(path.join(ROOT, layer.path)), `${layer.path} exists`);
    equal(sha256File(path.join(ROOT, layer.path)), layer.sha256, `${layer.path} hash remains bound`);
  }
  equal(actual.status, "READY", "production grip-capable asset passes occlusion preflight");
  equal(actual.blockerCodes.length, 0, "production occlusion has no blockers");
  check(actual.checks.find((entry) => entry.checkId === "GRIP_INTERSECTION").status === "PASS", "handle intersects empty grip channel");
  check(actual.checks.find((entry) => entry.checkId === "PARTIAL_OCCLUSION").status === "PASS", "front fingers partially occlude object bounds");
  check(actual.semanticGeometryPassPreserved, "semantic geometry PASS remains truthful");
  check(actual.hairContactGeometrySatisfied, "hair contact geometry remains satisfied");
  check(actual.entityOwnershipSatisfied && actual.objectContinuitySatisfied, "ownership and continuity remain satisfied");
  equal(actual.authoritativeObjectCount, 1, "one authoritative object remains");
  equal(actual.occlusionPreflightSha256, stored.occlusionPreflightSha256, "stored occlusion preflight matches current state");

  const duplicateScene = JSON.parse(JSON.stringify(sceneRequest)); duplicateScene.objects.push(JSON.parse(JSON.stringify(duplicateScene.objects[0])));
  check(prepareInteractionOcclusion({ root: ROOT, frameRequest: request, sceneRequest: duplicateScene, teachingAction, geometryPreflight }).blockerCodes.includes("DUPLICATE_AUTHORITATIVE_OBJECT"), "duplicate object fails");
  const driftScene = JSON.parse(JSON.stringify(sceneRequest)); driftScene.continuity.objects[0].assetId = "stale_asset";
  check(prepareInteractionOcclusion({ root: ROOT, frameRequest: request, sceneRequest: driftScene, teachingAction, geometryPreflight }).blockerCodes.includes("OBJECT_ASSET_CONTINUITY_DRIFT"), "continuity mismatch fails");
  check(prepareInteractionOcclusion({ root: ROOT, frameRequest: request, sceneRequest, teachingAction, geometryPreflight: { ...geometryPreflight, entityOwnershipSatisfied: false } }).blockerCodes.includes("ACTOR_OBJECT_OWNERSHIP_MISMATCH"), "ownership mismatch fails");

  const candidateDir = "data/production-frames/brush_hair/scene_03";
  equal(sha256File(path.join(ROOT, candidateDir, "brush_hair_scene_03_native_candidate_v1.png")), "3788348b1e8fdabe083b8c10c5533b62f46c57d33e9f5919df9a0eb50328c4de", "Candidate 1 preserved");
  equal(sha256File(path.join(ROOT, candidateDir, "brush_hair_scene_03_native_candidate_v2.png")), "911ba61af05d9ebd98022f317735034d27d69f507634072e1bd1d69c0cf8d068", "Candidate 2 preserved");
  equal(sha256File(path.join(ROOT, candidateDir, "brush_hair_scene_03_native_candidate_v3.png")), "b470e601e2d15ecaa5ab6bf6ffeaa5cfb5467831816b3a9b410e4b88c7f49311", "Candidate 3 preserved");
  const review3 = read(`${candidateDir}/brush_hair_scene_03_native_candidate_v3.review.json`);
  equal(review3.decision, "REJECTED", "Candidate 3 rejection persisted");
  check(review3.machineGeometryAssessment === "PASS" && review3.visualPhysicalIntegrationAssessment === "FAIL", "geometry and visual review remain distinct");
  const candidate4Path = path.join(ROOT, candidateDir, "brush_hair_scene_03_native_candidate_v4.png");
  if (fs.existsSync(candidate4Path)) {
    const manifest4 = read(`${candidateDir}/brush_hair_scene_03_native_candidate_v4.manifest.json`);
    const quality4 = read(`${candidateDir}/brush_hair_scene_03_native_candidate_v4.quality.json`);
    const review4 = read(`${candidateDir}/brush_hair_scene_03_native_candidate_v4.review.json`);
    equal(manifest4.pixelCompositionCount, 1, "Candidate 4 composed exactly once");
    equal(manifest4.humanReviewStatus, "COMPLETED", "Candidate 4 human review completed");
    equal(manifest4.approvalState, "REJECTED", "Candidate 4 is formally rejected");
    equal(manifest4.animationSourceEligible, false, "Candidate 4 is not animation eligible");
    equal(quality4.humanReviewStatus, "COMPLETED", "Candidate 4 quality report reflects completed review");
    equal(quality4.approvalState, "REJECTED", "Candidate 4 quality report reflects rejection");
    equal(review4.decision, "REJECTED", "Candidate 4 rejection review persisted");
    equal(
      review4.reasons.join("|"),
      [
        "PHYSICAL_INTERACTION_NOT_BELIEVABLE",
        "HAND_OBJECT_GRIP_NOT_BELIEVABLE",
        "REQUIRED_OBJECT_NOT_VISUALLY_HELD",
        "TEACHING_ACTION_UNCLEAR",
        "SCENE_INTEGRATION_FAILURE",
      ].join("|"),
      "Candidate 4 review reasons match the Sprint 6.3 directive"
    );
    check(Object.values(manifest4.qualityReport.externalActivity).every((count) => count === 0), "Candidate 4 has zero external execution");
    equal(sha256File(candidate4Path), manifest4.outputSha256, "Candidate 4 output hash validates");
    equal(manifest4.lineage.interactionOcclusionLayers.map((entry) => entry.layerRole).join("|"), "CHARACTER_BASE|HAND_BACK|EXTERNAL_OBJECT|HAND_FRONT", "Candidate 4 persisted the required layer order");
  } else {
    equal(actual.compositionEligible, true, "Candidate 4 remains absent until explicit gated creation");
  }

  const reusable = ["interactionOcclusionContract.js", "gripLayerResolver.js", "interactionOcclusionResolver.js", "occlusionAwareComposition.js", "occlusionPreflight.js"];
  const forbidden = /brush_hair|scene_03|hairbrush|object_hair_brush_v2|put_on_shoes|shoe_right/i;
  for (const file of reusable) check(!forbidden.test(fs.readFileSync(path.join(ROOT, "lib/native-production-frame-engine", file), "utf8")), `${file} contains no skill-specific implementation`);
  return { assertionCount };
}

module.exports = { runInteractionOcclusionTests };
