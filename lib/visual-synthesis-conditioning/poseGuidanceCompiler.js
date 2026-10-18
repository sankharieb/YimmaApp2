"use strict";

function collectRelationshipRoles(entityId, relationships) {
  const roles = new Set();
  relationships.forEach((relationship) => {
    if (relationship.subject.entityId === entityId) {
      roles.add(relationship.relationshipType);
    }
    if (relationship.object.entityId === entityId) {
      roles.add(`TARGET_OF_${relationship.relationshipType}`);
    }
  });
  return [...roles].sort();
}

function inferBodyRequirements(entity, relationships) {
  const requirements = [];
  relationships.forEach((relationship) => {
    if (relationship.subject.entityId === entity.entityId && relationship.subject.region) {
      requirements.push(`${String(relationship.subject.region).toUpperCase()}_ENGAGED`);
    }
    if (relationship.object.entityId === entity.entityId && relationship.object.region) {
      requirements.push(`${String(relationship.object.region).toUpperCase()}_VISIBLE`);
    }
  });

  if (entity.requiredState?.bodyState) {
    requirements.push(`BODY_STATE_${String(entity.requiredState.bodyState).toUpperCase()}`);
  }
  if (entity.requiredState?.attentionTarget) {
    requirements.push(`ATTENTION_TARGET_${String(entity.requiredState.attentionTarget).toUpperCase()}`);
  }

  return [...new Set(requirements)].sort();
}

function compilePoseGuidance(specification) {
  return {
    entities: specification.entities
      .filter((entity) => entity.entityType === "CHARACTER")
      .map((entity) => ({
        entityId: entity.entityId,
        bodyState: entity.requiredState?.bodyState || "UNSPECIFIED",
        interactionRole: entity.teachingRole || entity.displayRole || "SUPPORTING_ENTITY",
        attentionTarget: entity.requiredState?.attentionTarget || null,
        requiredBodyEvidence: inferBodyRequirements(entity, specification.relationships),
        relationshipRoles: collectRelationshipRoles(entity.entityId, specification.relationships),
      })),
  };
}

module.exports = {
  compilePoseGuidance,
};
