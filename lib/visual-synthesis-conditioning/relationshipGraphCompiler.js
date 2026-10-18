"use strict";

function compileRelationshipGraph(specification) {
  return {
    relationships: specification.relationships.map((relationship) => ({
      relationshipId: relationship.relationshipId,
      relationshipType: relationship.relationshipType,
      subject: {
        entityId: relationship.subject.entityId,
        region: relationship.subject.region || null,
      },
      object: {
        entityId: relationship.object.entityId,
        region: relationship.object.region || null,
      },
      authority: relationship.authority || "UNSPECIFIED",
      requiredVisualEvidence: [...(relationship.requiredVisualEvidence || [])].sort(),
      interactionClass: relationship.interactionClass || null,
      deformableInteraction: relationship.deformableInteraction === true,
      requirementStatus: "REQUIRED",
      observablePriority: relationship.observablePriority || "MEDIUM",
      continuityReferences: [
        relationship.subject.entityId,
        relationship.object.entityId,
      ].sort(),
    })),
  };
}

module.exports = {
  compileRelationshipGraph,
};
