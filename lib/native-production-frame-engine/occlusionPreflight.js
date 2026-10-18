"use strict";

const fs = require("fs");
const path = require("path");
const crypto = require("crypto");
const { stableHash } = require("./nativeFrameCompositionPreflight");
const { validateInteractionOcclusionMetadata } = require("./interactionOcclusionContract");
const { resolveInteractionOcclusion } = require("./interactionOcclusionResolver");
const { buildOcclusionAwareLayerPlan } = require("./occlusionAwareComposition");
const { transformedSourcePoint } = require("./semanticObjectTransformSolver");

function readJson(root, relativePath) { return JSON.parse(fs.readFileSync(path.join(root, relativePath), "utf8")); }
function sha256File(absolutePath) { return crypto.createHash("sha256").update(fs.readFileSync(absolutePath)).digest("hex"); }
function transformedBounds(metadata, bounds, transform) {
  const points = [
    { x: bounds.x, y: bounds.y }, { x: bounds.x + bounds.width, y: bounds.y },
    { x: bounds.x, y: bounds.y + bounds.height }, { x: bounds.x + bounds.width, y: bounds.y + bounds.height },
  ].map((point) => transformedSourcePoint(metadata, point, transform));
  const minX = Math.min(...points.map((point) => point.x)); const maxX = Math.max(...points.map((point) => point.x));
  const minY = Math.min(...points.map((point) => point.y)); const maxY = Math.max(...points.map((point) => point.y));
  return { x: minX, y: minY, width: maxX - minX, height: maxY - minY };
}
function solvedObjectBounds(solution, metadata) {
  if (!solution?.transform || !metadata) return null;
  const bounds = metadata.alphaBoundsPx;
  return transformedBounds(metadata, { x: bounds.left / metadata.sourceDimensions.width, y: bounds.top / metadata.sourceDimensions.height, width: bounds.width / metadata.sourceDimensions.width, height: bounds.height / metadata.sourceDimensions.height }, solution.transform);
}

function prepareInteractionOcclusion(input) {
  const config = input.frameRequest.interactionOcclusion;
  if (!config) return null;
  const library = input.metadataLibrary || readJson(input.root, config.metadataLibrary);
  const actorReference = input.sceneRequest.learner.bodyPoseReferences[0];
  const metadata = (library.assets || []).find((entry) => entry.assetId === actorReference.assetId) || null;
  const blockers = [];
  if (!metadata) blockers.push("OCCLUSION_METADATA_MISSING");
  else blockers.push(...validateInteractionOcclusionMetadata(metadata, actorReference).errors);
  const actorLayer = input.frameRequest.layers.find((layer) => layer.entity === input.teachingAction.actor.participantId);
  const spatialLibrary = input.frameRequest.semanticGeometry ? readJson(input.root, input.frameRequest.semanticGeometry.metadataLibrary) : { assets: [] };
  const actorSpatial = spatialLibrary.assets.find((entry) => entry.assetId === actorReference.assetId) || null;
  const objectSolution = input.geometryPreflight.solutions?.[0] || null;
  const objectSpatial = spatialLibrary.assets.find((entry) => entry.assetId === input.sceneRequest.objects?.[0]?.reference?.assetId) || null;
  if (metadata && actorSpatial && actorLayer) for (const region of metadata.regions || []) region.frameBounds = transformedBounds(actorSpatial, region.normalizedBounds, actorLayer.transform);
  const objectBounds = input.objectBounds || solvedObjectBounds(objectSolution, objectSpatial);
  const front = metadata?.regions?.find((region) => region.layerRole === "HAND_FRONT")?.frameBounds;
  const overlapArea = front && objectBounds ? Math.max(0, Math.min(front.x + front.width, objectBounds.x + objectBounds.width) - Math.max(front.x, objectBounds.x)) * Math.max(0, Math.min(front.y + front.height, objectBounds.y + objectBounds.height) - Math.max(front.y, objectBounds.y)) : 0;
  const derivedVisibleFraction = objectBounds ? Math.max(0, 1 - overlapArea / (objectBounds.width * objectBounds.height)) : null;
  const resolution = resolveInteractionOcclusion({ teachingAction: input.teachingAction, metadata, actorReference, objectBounds, objectVisibleFraction: Number.isFinite(input.objectVisibleFraction) ? input.objectVisibleFraction : derivedVisibleFraction, minimumVisibleFraction: config.minimumVisibleFraction });
  blockers.push(...resolution.blockerCodes);
  const layerPlans = resolution.resolutions.map(buildOcclusionAwareLayerPlan);
  blockers.push(...layerPlans.flatMap((plan) => plan.blockerCodes));
  if (metadata?.decompositionAssessment?.status === "AVAILABLE") {
    const integrityPath = metadata.decompositionAssessment.integrityReport;
    const integrity = integrityPath ? readJson(input.root, integrityPath) : null;
    if (!integrity || integrity.status !== "PASS" || integrity.exactVisiblePixelRecomposition !== true || integrity.sourceSha256 !== actorReference.sha256) blockers.push("LAYER_RECOMPOSITION_INTEGRITY_FAILED");
    for (const source of [metadata.baseLayer, ...(metadata.regions || []).filter((region) => ["HAND_BACK", "HAND_FRONT"].includes(region.layerRole))]) {
      const absolute = source?.layerPath ? path.join(input.root, source.layerPath) : null;
      if (!absolute || !fs.existsSync(absolute) || sha256File(absolute) !== source.layerSha256) blockers.push("OCCLUSION_LAYER_HASH_MISMATCH");
    }
  }
  const authoritativeObjects = (input.sceneRequest.objects || []).filter((object) => object.required);
  const authoritativeObjectCount = authoritativeObjects.length;
  if (authoritativeObjectCount !== 1) blockers.push("DUPLICATE_AUTHORITATIVE_OBJECT");
  const objectContinuitySatisfied = authoritativeObjects.every((object) => (input.sceneRequest.continuity?.objects || []).some((binding) => binding.continuityId === object.continuityId && binding.assetId === object.reference.assetId));
  if (!objectContinuitySatisfied) blockers.push("OBJECT_ASSET_CONTINUITY_DRIFT");
  const entityOwnershipSatisfied = input.geometryPreflight.entityOwnershipSatisfied === true;
  if (!entityOwnershipSatisfied) blockers.push("ACTOR_OBJECT_OWNERSHIP_MISMATCH");
  const geometryReady = input.geometryPreflight.status === "READY" && input.geometryPreflight.attachmentConstraintSatisfied && input.geometryPreflight.contactConstraintSatisfied;
  if (!geometryReady) blockers.push("SEMANTIC_GEOMETRY_NOT_READY");
  const syntheticAnatomyCreated = metadata?.syntheticAnatomyCreated !== false;
  if (syntheticAnatomyCreated) blockers.push("SYNTHETIC_ANATOMY_PROHIBITED");
  const blockerCodes = [...new Set(blockers)].sort();
  const grip = resolution.resolutions[0]?.gripLayerResolution || null;
  const checks = [
    { checkId: "INTERACTION_RELATIONSHIP", status: resolution.relationships.length ? "PASS" : "FAIL" },
    { checkId: "OBJECT_AUTHORITY", status: authoritativeObjectCount === 1 ? "PASS" : "FAIL" },
    { checkId: "FRONT_BACK_REGIONS", status: grip?.handBackRegion && grip?.handFrontRegion ? "PASS" : "FAIL" },
    { checkId: "METADATA_HASH", status: metadata && !blockers.includes("OCCLUSION_METADATA_ASSET_HASH_MISMATCH") ? "PASS" : "FAIL" },
    { checkId: "GRIP_INTERSECTION", status: grip?.handBackRegion && grip?.handFrontRegion ? (grip.objectIntersectsGripRegion ? "PASS" : "FAIL") : "NOT_EVALUATED" },
    { checkId: "PARTIAL_OCCLUSION", status: grip?.handBackRegion && grip?.handFrontRegion ? (grip.objectPartiallyOccluded ? "PASS" : "FAIL") : "NOT_EVALUATED" },
    { checkId: "OBJECT_VISIBILITY", status: grip?.objectVisibleFraction == null ? "NOT_EVALUATED" : grip.objectVisibleFraction >= config.minimumVisibleFraction ? "PASS" : "FAIL" },
    { checkId: "CONTACT_GEOMETRY", status: input.geometryPreflight.contactConstraintSatisfied ? "PASS" : "FAIL" },
    { checkId: "OBJECT_CONTINUITY", status: objectContinuitySatisfied ? "PASS" : "FAIL" },
    { checkId: "DUPLICATE_OBJECT", status: authoritativeObjectCount === 1 ? "PASS" : "FAIL" },
    { checkId: "NO_SYNTHETIC_ANATOMY", status: syntheticAnatomyCreated ? "FAIL" : "PASS" },
    { checkId: "LAYER_ORDER", status: layerPlans.length && layerPlans.every((plan) => plan.status === "READY") ? "PASS" : "FAIL" },
  ];
  const base = {
    contractName: "InteractionOcclusionPreflightResult",
    schemaVersion: "1.0.0",
    status: blockerCodes.length ? "BLOCKED" : "READY",
    compositionEligible: blockerCodes.length === 0,
    metadataLibrary: config.metadataLibrary,
    metadataVersion: metadata?.metadataVersion || null,
    assetId: metadata?.assetId || null,
    assetSha256: metadata?.assetSha256 || null,
    decompositionAssessment: metadata?.decompositionAssessment || null,
    resolution,
    layerPlans,
    checks,
    semanticGeometryStatus: input.geometryPreflight.status,
    semanticGeometryPassPreserved: geometryReady,
    hairContactGeometrySatisfied: input.geometryPreflight.contactConstraintSatisfied,
    entityOwnershipSatisfied,
    objectContinuitySatisfied,
    authoritativeObjectCount,
    syntheticAnatomyCreated,
    blockerCodes,
    executionActivity: { pixelCompositionCount: 0, networkCalls: 0, providerCalls: 0, externalModelCalls: 0, imageGenerationCalls: 0, videoGenerationCalls: 0 },
  };
  return { ...base, occlusionPreflightSha256: stableHash(base) };
}

module.exports = { prepareInteractionOcclusion };
