"use strict";

const assert = require("assert");
const fs = require("fs");
const path = require("path");
const {
  validateSemanticSpatialAnchor,
  validateSemanticContactRegion,
  validateAssetSpatialMetadata,
  transformedSourcePoint,
  deriveSemanticConstraints,
  solveSemanticObjectTransform,
  prepareSemanticGeometry,
  sha256File,
  stableHash,
} = require("../../lib/native-production-frame-engine");

const ROOT = path.resolve(__dirname, "../..");
const read = (relativePath) => JSON.parse(fs.readFileSync(path.join(ROOT, relativePath), "utf8"));

async function runSemanticGeometryTests() {
  let assertionCount = 0;
  const check = (value, message) => { assertionCount += 1; assert.ok(value, message); };
  const equal = (actual, expected, message) => { assertionCount += 1; assert.strictEqual(actual, expected, message); };
  const metadataLibrary = read("data/native-production-frame-engine/semantic-spatial-metadata.v1.json");
  const request = read("data/native-production-frame-engine/brush_hair_scene_03.v3.json");
  const sceneRequest = read(request.contracts.sceneRequest);
  const teachingAction = read(request.contracts.teachingAction);
  const storedPreflight = read("data/native-production-frame-engine/scene_03_semantic_geometry_preflight_v1.json");
  const learnerMetadata = metadataLibrary.assets.find((entry) => entry.assetId === "learner_pose_right_hand_grip_ready_near_head_v1");
  const objectMetadata = metadataLibrary.assets.find((entry) => entry.assetId === "object_hair_brush_v2");
  const learnerReference = sceneRequest.learner.bodyPoseReferences[0];
  const objectReference = sceneRequest.objects[0].reference;

  check(validateSemanticSpatialAnchor(learnerMetadata.anchors[0], learnerMetadata.assetId).valid, "learner grip anchor validates");
  check(validateSemanticContactRegion(learnerMetadata.contactRegions[0], learnerMetadata.assetId).valid, "learner contact region validates");
  check(validateAssetSpatialMetadata(learnerMetadata, learnerReference).valid, "learner metadata binds to source hash");
  check(validateAssetSpatialMetadata(objectMetadata, objectReference).valid, "object metadata binds to source hash");
  const stale = JSON.parse(JSON.stringify(objectMetadata)); stale.assetSha256 = "0".repeat(64);
  check(validateAssetSpatialMetadata(stale, objectReference).errors.includes("SEMANTIC_ANCHOR_ASSET_HASH_MISMATCH"), "stale metadata fails closed");
  check(!validateSemanticSpatialAnchor({ ...learnerMetadata.anchors[0], normalizedPosition: { x: 2, y: 0 } }, learnerMetadata.assetId).valid, "out-of-bounds anchor fails");
  check(!validateSemanticContactRegion({ ...learnerMetadata.contactRegions[0], normalizedBounds: { x: 0.9, y: 0.9, width: 0.2, height: 0.2 } }, learnerMetadata.assetId).valid, "out-of-bounds contact region fails");

  const learnerLayer = request.layers.find((layer) => layer.entity === "learner");
  const transformed = transformedSourcePoint(learnerMetadata, learnerMetadata.anchors[0].normalizedPosition, learnerLayer.transform);
  check(Number.isFinite(transformed.x) && Number.isFinite(transformed.y), "normalized anchor transforms to frame pixels");
  const constraints = deriveSemanticConstraints(teachingAction, { learner: learnerMetadata, hairbrush: objectMetadata }, request.semanticGeometry.tolerances);
  equal(constraints.blockerCodes.length, 0, "relationships resolve without blockers");
  equal(constraints.attachments[0].relationship, "HOLDS", "TeachingAction derives attachment");
  equal(constraints.contacts[0].relationship, "CONTACT", "TeachingAction derives contact");
  equal(constraints.attachments[0].actorAnchorId, "learner_right_hand_grip", "right-hand grip selected");
  equal(constraints.contacts[0].sourceAnchorId, "object_bristle_contact", "object contact anchor selected");
  equal(constraints.contacts[0].targetRegionId, "learner_top_of_head_contact_region", "target contact region selected");
  const missing = deriveSemanticConstraints(teachingAction, { learner: { ...learnerMetadata, anchors: [] }, hairbrush: objectMetadata });
  check(missing.blockerCodes.includes("SEMANTIC_ANCHOR_MISSING"), "missing anchors fail closed");
  const incompatibleObject = { ...objectMetadata, anchors: [{ ...objectMetadata.anchors.find((entry) => entry.anchorId === "object_handle_grip"), anchorType: "CONTACT" }] };
  const incompatibleAction = { objectRelationships: [{ relationshipId: "attach", actorParticipantId: "learner", actorBodyPart: "RIGHT_HAND", objectId: "hairbrush", objectRegion: "HANDLE", relationshipType: "ATTACHED_TO_ACTOR" }], contactRelationships: [] };
  check(deriveSemanticConstraints(incompatibleAction, { learner: learnerMetadata, hairbrush: incompatibleObject }).blockerCodes.includes("ATTACHMENT_ANCHORS_INCOMPATIBLE"), "incompatible attachment anchors fail closed");

  const solutionInput = {
    actorMetadata: learnerMetadata,
    objectMetadata,
    actorGripAnchor: learnerMetadata.anchors[0],
    actorContactRegion: learnerMetadata.contactRegions[0],
    objectGripAnchor: objectMetadata.anchors.find((entry) => entry.anchorId === "object_handle_grip"),
    objectContactAnchor: objectMetadata.anchors.find((entry) => entry.anchorId === "object_bristle_contact"),
    actorTransform: learnerLayer.transform,
    attachmentConstraint: constraints.attachments[0],
    contactConstraint: constraints.contacts[0],
    allowedTransformPolicy: request.semanticGeometry.allowedTransformPolicy,
  };
  const first = solveSemanticObjectTransform(solutionInput);
  const second = solveSemanticObjectTransform(solutionInput);
  equal(first.status, "READY", "dual constraints solve");
  equal(stableHash(first), stableHash(second), "solver is deterministic");
  check(first.rotationDegrees !== 0, "solver supports rotation");
  check(first.scale > 0, "solver supports uniform scaling");
  check(Number.isInteger(first.translation.x) && Number.isInteger(first.translation.y), "solver supports translation");
  check(first.distortion.uniformScale && !first.distortion.nonUniformScaleApplied, "non-uniform distortion forbidden");
  check(first.gripResidualPx <= constraints.attachments[0].tolerancePx, "grip residual within tolerance");
  check(first.contactResidualPx <= constraints.contacts[0].tolerancePx, "contact residual within tolerance");
  check(first.attachmentConstraintSatisfied && first.contactConstraintSatisfied, "both constraints satisfied");
  equal(solveSemanticObjectTransform({ ...solutionInput, allowedTransformPolicy: { ...request.semanticGeometry.allowedTransformPolicy, maxScale: 0.11 } }).status, "BLOCKED", "unsatisfiable transform fails closed");

  const genericActor = { sourceDimensions: { width: 100, height: 100 }, alphaBoundsPx: { left: 0, top: 0, width: 100, height: 100 }, anchors: [{ anchorId: "foot_anchor", assetId: "actor", anchorType: "ATTACHMENT", semanticRegion: "FOOT", normalizedPosition: { x: 0.5, y: 0.8 }, confidenceState: "HUMAN_VERIFIED" }], contactRegions: [{ regionId: "body_target", assetId: "actor", semanticRegion: "BODY_TARGET", normalizedBounds: { x: 0.4, y: 0.1, width: 0.2, height: 0.2 }, preferredContactPoint: { x: 0.5, y: 0.2 }, allowedTolerancePx: 2 }] };
  const genericObject = { sourceDimensions: { width: 100, height: 100 }, alphaBoundsPx: { left: 0, top: 0, width: 100, height: 100 }, anchors: [{ anchorId: "opening_anchor", assetId: "object", anchorType: "ATTACHMENT", semanticRegion: "OPENING", normalizedPosition: { x: 0.5, y: 0.8 }, confidenceState: "HUMAN_VERIFIED" }, { anchorId: "object_contact", assetId: "object", anchorType: "CONTACT", semanticRegion: "CONTACT_EDGE", normalizedPosition: { x: 0.5, y: 0.2 }, confidenceState: "HUMAN_VERIFIED" }], contactRegions: [] };
  const genericAction = { objectRelationships: [{ relationshipId: "insert", actorParticipantId: "actor", actorBodyPart: "FOOT", actorAnchorType: "ATTACHMENT", objectId: "object", objectRegion: "OPENING", objectAnchorType: "ATTACHMENT", relationshipType: "INSERTS_INTO" }], contactRelationships: [{ contactId: "contact", sourceObjectId: "object", sourceRegion: "CONTACT_EDGE", targetParticipantId: "actor", targetRegion: "BODY_TARGET", contactType: "ENCLOSURE_CONTACT" }] };
  const genericConstraints = deriveSemanticConstraints(genericAction, { actor: genericActor, object: genericObject }, { attachmentPx: 2, contactPx: 2 });
  equal(genericConstraints.blockerCodes.length, 0, "generic foot/opening fixture resolves through same contracts");
  equal(genericConstraints.attachments[0].actorAnchorId, "foot_anchor", "generic attachment anchor selected");
  const genericSolution = solveSemanticObjectTransform({ actorMetadata: genericActor, objectMetadata: genericObject, actorGripAnchor: genericActor.anchors[0], actorContactRegion: genericActor.contactRegions[0], objectGripAnchor: genericObject.anchors[0], objectContactAnchor: genericObject.anchors[1], actorTransform: { resizeHeight: 200, left: 0, top: 0 }, attachmentConstraint: genericConstraints.attachments[0], contactConstraint: genericConstraints.contacts[0], allowedTransformPolicy: { uniformScale: true, rotation: true, translation: true, minScale: 0.1, maxScale: 5, maxAbsRotationDegrees: 180 } });
  equal(genericSolution.status, "READY", "generic fixture uses same dual-constraint solver");

  const basePreflight = { status: "READY" };
  const live = prepareSemanticGeometry({ root: ROOT, frameRequest: request, sceneRequest, teachingAction, basePreflight });
  equal(live.status, "READY", "integrated geometry preflight ready");
  equal(live.semanticGeometrySha256, storedPreflight.semanticGeometrySha256, "stored preflight matches current preparation");
  check(live.entityOwnershipSatisfied && live.objectContinuitySatisfied, "ownership and continuity gates preserved");
  equal(live.authoritativeObjectCount, 1, "exactly one authoritative required object");
  const brokenLibrary = JSON.parse(JSON.stringify(metadataLibrary)); brokenLibrary.assets.find((entry) => entry.assetId === objectReference.assetId).assetSha256 = "f".repeat(64);
  equal(prepareSemanticGeometry({ root: ROOT, frameRequest: request, sceneRequest, teachingAction, basePreflight, metadataLibrary: brokenLibrary }).status, "BLOCKED", "candidate blocked before valid geometry");

  const candidate1 = "data/production-frames/brush_hair/scene_03/brush_hair_scene_03_native_candidate_v1.png";
  const candidate2 = "data/production-frames/brush_hair/scene_03/brush_hair_scene_03_native_candidate_v2.png";
  const candidate3 = "data/production-frames/brush_hair/scene_03/brush_hair_scene_03_native_candidate_v3.png";
  equal(sha256File(path.join(ROOT, candidate1)), "3788348b1e8fdabe083b8c10c5533b62f46c57d33e9f5919df9a0eb50328c4de", "Candidate 1 preserved");
  equal(sha256File(path.join(ROOT, candidate2)), "911ba61af05d9ebd98022f317735034d27d69f507634072e1bd1d69c0cf8d068", "Candidate 2 preserved");
  const review2 = read(candidate2.replace(/\.png$/, ".review.json"));
  equal(review2.decision, "REJECTED", "Candidate 2 formally rejected");
  check(review2.reasons.includes("REQUIRED_OBJECT_NOT_HELD") && review2.reasons.includes("REQUIRED_CONTACT_UNCLEAR"), "Candidate 2 reasons persisted");
  check(fs.existsSync(path.join(ROOT, candidate3)), "Candidate 3 exists after gated execution");
  const manifest3 = read(candidate3.replace(/\.png$/, ".manifest.json"));
  equal(manifest3.humanReviewStatus, "COMPLETED", "Candidate 3 human review completed");
  equal(manifest3.approvalState, "REJECTED", "Candidate 3 rejection persists");
  equal(manifest3.animationSourceEligible, false, "Candidate 3 is not animation eligible");
  equal(manifest3.pixelCompositionCount, 1, "Candidate 3 composed exactly once");
  check(manifest3.geometryPreflight.attachmentConstraintSatisfied && manifest3.geometryPreflight.contactConstraintSatisfied, "Candidate 3 geometry gates persisted");
  check(Object.values(manifest3.qualityReport.externalActivity).every((count) => count === 0), "Candidate 3 has zero external activity");
  equal(sha256File(path.join(ROOT, candidate3)), manifest3.outputSha256, "Candidate 3 output hash validates");

  const reusableFiles = ["semanticSpatialAnchor.js", "semanticRelationshipConstraints.js", "semanticObjectTransformSolver.js", "semanticGeometryPreflight.js"];
  const forbidden = /brush_hair|scene_03|hairbrush|put_on_shoes|skillId\s*===|sceneId\s*===|objectId\s*===\s*["']object_hair_brush_v2/i;
  for (const file of reusableFiles) check(!forbidden.test(fs.readFileSync(path.join(ROOT, "lib/native-production-frame-engine", file), "utf8")), `${file} has no skill-specific branching`);
  const createScript = fs.readFileSync(path.join(ROOT, "scripts/create-sprint-6-2d-candidate.js"), "utf8");
  check(createScript.includes("CANDIDATE_THREE_ALREADY_EXISTS") && !createScript.includes("retry"), "exactly-one execution guard exists without retry");
  return { assertionCount };
}

module.exports = { runSemanticGeometryTests };
