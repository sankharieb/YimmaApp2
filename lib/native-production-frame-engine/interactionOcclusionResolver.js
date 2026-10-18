"use strict";

const { validateInteractionOcclusionContract } = require("./interactionOcclusionContract");
const { resolveGripLayers } = require("./gripLayerResolver");

function deriveInteractionOcclusionRelationships(teachingAction) {
  return (teachingAction.objectRelationships || []).map((entry) => {
    const holding = entry.relationshipType === "ATTACHED_TO_ACTOR";
    const insertion = entry.relationshipType === "INSERTS_INTO";
    return {
      contractName: "InteractionOcclusionRelationship",
      schemaVersion: "1.0.0",
      relationshipId: entry.relationshipId,
      relationship: holding ? "HOLDS" : String(entry.relationshipType || "").toUpperCase(),
      actorEntityId: entry.actorParticipantId,
      actorRegion: String(entry.actorBodyPart || "").toUpperCase(),
      targetEntityId: entry.objectId,
      targetRegion: String(entry.objectRegion || "OBJECT_REGION").toUpperCase(),
      layering: insertion ? ["CHARACTER_BASE", "BODY_BACK", "EXTERNAL_OBJECT", "BODY_FRONT"] : ["CHARACTER_BASE", "HAND_BACK", "EXTERNAL_OBJECT", "HAND_FRONT"],
      backLayerRole: insertion ? "BODY_BACK" : "HAND_BACK",
      frontLayerRole: insertion ? "BODY_FRONT" : "HAND_FRONT",
      requiresPartialObjectOcclusion: true,
      requiresVisibleGripEvidence: holding,
    };
  });
}

function resolveInteractionOcclusion(input) {
  const relationships = deriveInteractionOcclusionRelationships(input.teachingAction);
  const blockers = [];
  const resolutions = relationships.map((relationship) => {
    blockers.push(...validateInteractionOcclusionContract(relationship).errors);
    const result = resolveGripLayers({ ...input, actorRegion: relationship.actorRegion, backLayerRole: relationship.backLayerRole, frontLayerRole: relationship.frontLayerRole, requiresPartialObjectOcclusion: relationship.requiresPartialObjectOcclusion });
    blockers.push(...result.blockerCodes);
    return { relationship, gripLayerResolution: result };
  });
  if (!relationships.length) blockers.push("OCCLUSION_RELATIONSHIP_MISSING");
  return { relationships, resolutions, blockerCodes: [...new Set(blockers)].sort(), status: blockers.length ? "BLOCKED" : "READY" };
}

module.exports = { deriveInteractionOcclusionRelationships, resolveInteractionOcclusion };
