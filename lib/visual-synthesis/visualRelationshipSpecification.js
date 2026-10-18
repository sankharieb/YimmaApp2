"use strict";

const RELATIONSHIP_TYPES = Object.freeze({
  HOLDS: "HOLDS",
  CONTACT: "CONTACT",
  POINTS_TO: "POINTS_TO",
  SUPPORTS_ACTION: "SUPPORTS_ACTION",
  INSERTS_INTO: "INSERTS_INTO",
  WEARS: "WEARS",
  LOOKS_AT: "LOOKS_AT",
  NEAR: "NEAR",
  ABOVE: "ABOVE",
});

function assertPlainObject(value, label) {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    throw new Error(`${label}_MUST_BE_OBJECT`);
  }
}

function assertNonEmptyString(value, label) {
  if (typeof value !== "string" || value.trim().length === 0) {
    throw new Error(`${label}_REQUIRED`);
  }
}

function normalizeEndpoint(endpoint, label) {
  assertPlainObject(endpoint, label);
  return {
    entityId: String(endpoint.entityId || "").trim(),
    region: endpoint.region ? String(endpoint.region).trim() : null,
  };
}

function createVisualRelationshipSpecification(input) {
  assertPlainObject(input, "VISUAL_RELATIONSHIP_SPECIFICATION");
  const relationship = {
    relationshipId: String(input.relationshipId || "").trim(),
    relationshipType: String(input.relationshipType || "").trim(),
    subject: normalizeEndpoint(input.subject, "VISUAL_RELATIONSHIP_SUBJECT"),
    object: normalizeEndpoint(input.object, "VISUAL_RELATIONSHIP_OBJECT"),
    authority: input.authority ? String(input.authority).trim() : null,
    requiredVisualEvidence: Array.isArray(input.requiredVisualEvidence)
      ? [...new Set(input.requiredVisualEvidence.filter(Boolean).map((entry) => String(entry).trim()))]
      : [],
    interactionClass: input.interactionClass ? String(input.interactionClass).trim() : null,
    deformableInteraction: input.deformableInteraction === true,
    observablePriority: input.observablePriority ? String(input.observablePriority).trim() : null,
  };

  validateVisualRelationshipSpecification(relationship);
  return relationship;
}

function validateVisualRelationshipSpecification(relationship) {
  assertPlainObject(relationship, "VISUAL_RELATIONSHIP_SPECIFICATION");
  assertNonEmptyString(relationship.relationshipId, "VISUAL_RELATIONSHIP_ID");
  assertNonEmptyString(relationship.relationshipType, "VISUAL_RELATIONSHIP_TYPE");
  if (!Object.values(RELATIONSHIP_TYPES).includes(relationship.relationshipType)) {
    throw new Error("VISUAL_RELATIONSHIP_TYPE_UNSUPPORTED");
  }
  assertNonEmptyString(relationship.subject.entityId, "VISUAL_RELATIONSHIP_SUBJECT_ENTITY_ID");
  assertNonEmptyString(relationship.object.entityId, "VISUAL_RELATIONSHIP_OBJECT_ENTITY_ID");
  if (!Array.isArray(relationship.requiredVisualEvidence) || relationship.requiredVisualEvidence.length === 0) {
    throw new Error("VISUAL_RELATIONSHIP_EVIDENCE_REQUIRED");
  }
}

module.exports = {
  RELATIONSHIP_TYPES,
  createVisualRelationshipSpecification,
  validateVisualRelationshipSpecification,
};
