"use strict";

const CONTACT_RELATIONSHIP_TYPES = Object.freeze(["HOLDS", "CONTACT", "INSERTS_INTO", "WEARS"]);

function normalizePersistence(relationshipType) {
  if (relationshipType === "HOLDS") {
    return "MAINTAINED_CONTACT";
  }
  if (relationshipType === "CONTACT") {
    return "STATIC_START_CONTACT";
  }
  if (relationshipType === "INSERTS_INTO") {
    return "TRANSITIONAL_INSERTION_CONTACT";
  }
  if (relationshipType === "WEARS") {
    return "MAINTAINED_ENCLOSURE_CONTACT";
  }
  return "CONTACT_REQUIRED";
}

function normalizeTargetRegion(relationship) {
  if (relationship.object.region) {
    return relationship.object.region;
  }
  if (relationship.relationshipType === "HOLDS") {
    return "primary_grip_region";
  }
  return "whole_entity_surface";
}

function compileContactMap(specification) {
  const contacts = specification.relationships
    .filter((relationship) => CONTACT_RELATIONSHIP_TYPES.includes(relationship.relationshipType))
    .map((relationship) => ({
      contactId: relationship.relationshipId,
      sourceEntityId: relationship.subject.entityId,
      sourceRegion: relationship.subject.region || "whole_entity_surface",
      targetEntityId: relationship.object.entityId,
      targetRegion: normalizeTargetRegion(relationship),
      relationshipType: relationship.relationshipType,
      required: true,
      persistence: normalizePersistence(relationship.relationshipType),
      visibilityPriority: relationship.observablePriority || "HIGH",
      observableEvidence: [...(relationship.requiredVisualEvidence || [])].sort(),
    }));

  return {
    required: contacts.length > 0,
    contacts,
  };
}

module.exports = {
  CONTACT_RELATIONSHIP_TYPES,
  compileContactMap,
};
