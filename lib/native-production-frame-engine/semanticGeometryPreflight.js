"use strict";

const fs = require("fs");
const path = require("path");
const { stableHash } = require("./nativeFrameCompositionPreflight");
const { validateAssetSpatialMetadata, findAnchor, findContactRegion } = require("./semanticSpatialAnchor");
const { deriveSemanticConstraints } = require("./semanticRelationshipConstraints");
const { solveSemanticObjectTransform } = require("./semanticObjectTransformSolver");

function readJson(root, relativePath) { return JSON.parse(fs.readFileSync(path.join(root, relativePath), "utf8")); }

function referencesByEntity(sceneRequest, teachingAction) {
  const result = {
    [teachingAction.actor.participantId]: sceneRequest.learner.bodyPoseReferences[0],
    [sceneRequest.yimma.characterId || "yimma"]: sceneRequest.yimma.poseReference,
  };
  for (const object of sceneRequest.objects || []) result[object.objectInstanceId] = object.reference;
  return result;
}

function metadataByEntity(library, references) {
  return Object.fromEntries(Object.entries(references).map(([entityId, reference]) => [entityId, (library.assets || []).find((item) => item.assetId === reference.assetId) || null]));
}

function prepareSemanticGeometry(input) {
  const config = input.frameRequest.semanticGeometry;
  if (!config) return null;
  const library = input.metadataLibrary || readJson(input.root, config.metadataLibrary);
  const references = referencesByEntity(input.sceneRequest, input.teachingAction);
  const entityMetadata = metadataByEntity(library, references);
  const blockers = [];
  for (const [entityId, reference] of Object.entries(references)) {
    if (![input.teachingAction.actor.participantId, ...(input.teachingAction.objectRelationships || []).map((entry) => entry.objectId)].includes(entityId)) continue;
    const metadata = entityMetadata[entityId];
    if (!metadata) blockers.push("SEMANTIC_ANCHOR_MISSING");
    else blockers.push(...validateAssetSpatialMetadata(metadata, reference).errors);
  }
  const constraints = deriveSemanticConstraints(input.teachingAction, entityMetadata, config.tolerances);
  blockers.push(...constraints.blockerCodes);
  const solutions = [];
  for (const attachment of constraints.attachments) {
    const contact = constraints.contacts.find((entry) => entry.sourceEntityId === attachment.objectEntityId);
    if (!contact) { blockers.push("CONTACT_REGION_MISSING"); continue; }
    const actorMetadata = entityMetadata[attachment.actorEntityId];
    const objectMetadata = entityMetadata[attachment.objectEntityId];
    const actorGripAnchor = (actorMetadata?.anchors || []).find((entry) => entry.anchorId === attachment.actorAnchorId);
    const objectGripAnchor = (objectMetadata?.anchors || []).find((entry) => entry.anchorId === attachment.objectAnchorId);
    const objectContactAnchor = (objectMetadata?.anchors || []).find((entry) => entry.anchorId === contact.sourceAnchorId);
    const actorContactRegion = (actorMetadata?.contactRegions || []).find((entry) => entry.regionId === contact.targetRegionId);
    const actorLayer = input.frameRequest.layers.find((layer) => layer.entity === attachment.actorEntityId);
    const objectLayer = input.frameRequest.layers.find((layer) => layer.entity === attachment.objectEntityId);
    if (!actorLayer || !objectLayer || !actorGripAnchor || !objectGripAnchor || !objectContactAnchor || !actorContactRegion) { blockers.push("SEMANTIC_ANCHOR_MISSING"); continue; }
    const solution = solveSemanticObjectTransform({ actorMetadata, objectMetadata, actorGripAnchor, actorContactRegion, objectGripAnchor, objectContactAnchor, actorTransform: actorLayer.transform, attachmentConstraint: attachment, contactConstraint: contact, allowedTransformPolicy: config.allowedTransformPolicy });
    solutions.push({ objectEntityId: attachment.objectEntityId, attachmentConstraintId: attachment.constraintId, contactConstraintId: contact.constraintId, ...solution });
    blockers.push(...solution.blockerCodes);
  }
  const continuitySatisfied = (input.sceneRequest.objects || []).every((object) => (input.sceneRequest.continuity?.objects || []).some((binding) => binding.continuityId === object.continuityId && binding.assetId === object.reference.assetId));
  if (!continuitySatisfied) blockers.push("OBJECT_ASSET_CONTINUITY_DRIFT");
  const authoritativeObjectCount = (input.sceneRequest.objects || []).filter((object) => object.required && object.duplicatePolicy === "FORBID").length;
  const ownershipSatisfied = input.basePreflight.status === "READY";
  const attachmentConstraintSatisfied = solutions.length > 0 && solutions.every((solution) => solution.attachmentConstraintSatisfied);
  const contactConstraintSatisfied = solutions.length > 0 && solutions.every((solution) => solution.contactConstraintSatisfied);
  if (!attachmentConstraintSatisfied && !blockers.includes("SEMANTIC_ANCHOR_MISSING")) blockers.push("CONTACT_CONSTRAINT_UNSATISFIABLE");
  if (!contactConstraintSatisfied && !blockers.includes("SEMANTIC_ANCHOR_MISSING")) blockers.push("CONTACT_CONSTRAINT_UNSATISFIABLE");
  const blockerCodes = [...new Set(blockers)].sort();
  const base = {
    contractName: "SemanticGeometryPreflightResult",
    schemaVersion: "1.0.0",
    status: blockerCodes.length ? "BLOCKED" : "READY",
    metadataLibrary: config.metadataLibrary,
    metadataVersions: Object.values(entityMetadata).filter(Boolean).map((item) => ({ assetId: item.assetId, metadataVersion: item.metadataVersion, assetSha256: item.assetSha256 })),
    constraints,
    solutions,
    attachmentConstraintSatisfied,
    contactConstraintSatisfied,
    objectContinuitySatisfied: continuitySatisfied,
    entityOwnershipSatisfied: ownershipSatisfied,
    compositionPreflightReady: input.basePreflight.status === "READY",
    authoritativeObjectCount,
    depthIntent: "OBJECT_OVER_ACTOR_AT_ATTACHMENT_AND_CONTACT",
    blockerCodes,
    executionActivity: { pixelCompositionCount: 0, networkCalls: 0, providerCalls: 0, externalModelCalls: 0, imageGenerationCalls: 0, videoGenerationCalls: 0 },
  };
  return { ...base, semanticGeometrySha256: stableHash(base) };
}

module.exports = { referencesByEntity, metadataByEntity, prepareSemanticGeometry };
