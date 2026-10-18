"use strict";

const { findAnchor, findContactRegion, semanticKey } = require("./semanticSpatialAnchor");

function required(value) { return value !== false; }

function deriveSemanticConstraints(teachingAction, entityMetadata, tolerances = {}) {
  const blockers = [];
  const attachments = [];
  const contacts = [];
  for (const relationship of teachingAction.objectRelationships || []) {
    const actorMetadata = entityMetadata[relationship.actorParticipantId];
    const objectMetadata = entityMetadata[relationship.objectId];
    const actorAnchorType = relationship.actorAnchorType || "GRIP";
    const objectAnchorType = relationship.objectAnchorType || actorAnchorType;
    const actorAnchor = findAnchor(actorMetadata || {}, actorAnchorType, relationship.actorBodyPart);
    const objectGripAnchors = (objectMetadata?.anchors || []).filter((anchor) => anchor.anchorType === objectAnchorType);
    const objectAnchor = relationship.objectRegion
      ? findAnchor(objectMetadata || {}, objectAnchorType, relationship.objectRegion)
      : objectGripAnchors.length === 1 ? objectGripAnchors[0] : null;
    const actorRegionAnchor = (actorMetadata?.anchors || []).find((anchor) => anchor.semanticRegion === semanticKey(relationship.actorBodyPart));
    const objectRegionAnchor = relationship.objectRegion
      ? (objectMetadata?.anchors || []).find((anchor) => anchor.semanticRegion === semanticKey(relationship.objectRegion))
      : (objectMetadata?.anchors || []).length === 1 ? objectMetadata.anchors[0] : null;
    if ((!actorAnchor || !objectAnchor) && actorRegionAnchor && objectRegionAnchor && actorRegionAnchor.anchorType !== objectRegionAnchor.anchorType) blockers.push("ATTACHMENT_ANCHORS_INCOMPATIBLE");
    else if (!actorAnchor || !objectAnchor) blockers.push("SEMANTIC_ANCHOR_MISSING");
    else if (actorAnchor.anchorType !== objectAnchor.anchorType) blockers.push("ATTACHMENT_ANCHORS_INCOMPATIBLE");
    attachments.push({
      contractName: "SemanticAttachmentConstraint",
      schemaVersion: "1.0.0",
      constraintId: relationship.relationshipId,
      actorEntityId: relationship.actorParticipantId,
      actorAnchorId: actorAnchor?.anchorId || null,
      objectEntityId: relationship.objectId,
      objectAnchorId: objectAnchor?.anchorId || null,
      relationship: relationship.relationshipType === "ATTACHED_TO_ACTOR" ? "HOLDS" : semanticKey(relationship.relationshipType),
      required: required(relationship.required),
      tolerancePx: tolerances.attachmentPx ?? 3,
    });
  }
  for (const relationship of teachingAction.contactRelationships || []) {
    const sourceMetadata = entityMetadata[relationship.sourceObjectId];
    const targetMetadata = entityMetadata[relationship.targetParticipantId];
    const sourceAnchor = findAnchor(sourceMetadata || {}, relationship.sourceAnchorType || "CONTACT", relationship.sourceRegion);
    const targetRegion = findContactRegion(targetMetadata || {}, relationship.targetRegion, relationship.startSpatialIntent);
    if (!sourceAnchor) blockers.push("SEMANTIC_ANCHOR_MISSING");
    if (!targetRegion) blockers.push("CONTACT_REGION_MISSING");
    contacts.push({
      contractName: "SemanticContactConstraint",
      schemaVersion: "1.0.0",
      constraintId: relationship.contactId,
      sourceEntityId: relationship.sourceObjectId,
      sourceAnchorId: sourceAnchor?.anchorId || null,
      targetEntityId: relationship.targetParticipantId,
      targetRegionId: targetRegion?.regionId || null,
      relationship: "CONTACT",
      required: required(relationship.required),
      tolerancePx: tolerances.contactPx ?? targetRegion?.allowedTolerancePx ?? 4,
    });
  }
  return { attachments, contacts, blockerCodes: [...new Set(blockers)].sort() };
}

module.exports = { deriveSemanticConstraints };
