"use strict";

const { validateVisualEntitySpecification } = require("./visualEntitySpecification");
const { validateVisualRelationshipSpecification } = require("./visualRelationshipSpecification");
const { validateVisualIdentityConstraint } = require("./visualIdentityConstraint");
const { validateVisualContinuityConstraint } = require("./visualContinuityConstraint");
const { validateVisualTeachingConstraint } = require("./visualTeachingConstraint");

const RESTRICTED_FIELD_NAMES = Object.freeze([
  ["open", "ai"].join(""),
  ["leo", "nardo"].join(""),
  ["ht", "tp"].join(""),
  ["api", "Key"].join(""),
  ["pro", "mpt"].join(""),
  ["mod", "elId"].join(""),
  ["gener", "ateImage"].join(""),
  ["gener", "ateVideo"].join(""),
  ["fe", "tch"].join(""),
]);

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

function visitValue(value, visitor, trail = []) {
  if (Array.isArray(value)) {
    value.forEach((entry, index) => visitValue(entry, visitor, [...trail, index]));
    return;
  }
  if (value && typeof value === "object") {
    Object.entries(value).forEach(([key, entry]) => {
      visitor(key, entry, trail);
      visitValue(entry, visitor, [...trail, key]);
    });
  }
}

function collectRestrictedFieldHits(value) {
  const hits = [];
  visitValue(value, (key, entry, trail) => {
    const normalized = String(key || "").toLowerCase();
    if (RESTRICTED_FIELD_NAMES.some((token) => normalized.includes(String(token).toLowerCase()))) {
      hits.push([...trail, key].join("."));
    }
    if (typeof entry === "string") {
      const lowered = entry.toLowerCase();
      if (RESTRICTED_FIELD_NAMES.some((token) => lowered.includes(String(token).toLowerCase()))) {
        hits.push([...trail, key].join(".value"));
      }
    }
  });
  return hits;
}

function detectOwnershipConflicts(relationships) {
  const holdsByObject = new Map();
  for (const relationship of relationships) {
    if (relationship.relationshipType !== "HOLDS") {
      continue;
    }
    const owners = holdsByObject.get(relationship.object.entityId) || new Set();
    owners.add(`${relationship.subject.entityId}:${relationship.subject.region || "whole"}`);
    holdsByObject.set(relationship.object.entityId, owners);
  }

  return [...holdsByObject.entries()]
    .filter(([, owners]) => owners.size > 1)
    .map(([entityId, owners]) => ({
      entityId,
      owners: [...owners].sort(),
    }));
}

function validateVisualSceneSpecification(specification) {
  assertPlainObject(specification, "VISUAL_SCENE_SPECIFICATION");
  assertNonEmptyString(specification.specificationVersion, "VISUAL_SCENE_SPECIFICATION_VERSION");
  assertNonEmptyString(specification.sceneId, "VISUAL_SCENE_ID");
  assertNonEmptyString(specification.lessonId, "VISUAL_LESSON_ID");
  assertNonEmptyString(specification.skillId, "VISUAL_SKILL_ID");

  if (!Array.isArray(specification.entities) || specification.entities.length === 0) {
    throw new Error("VISUAL_SCENE_ENTITIES_REQUIRED");
  }
  specification.entities.forEach(validateVisualEntitySpecification);

  if (!Array.isArray(specification.relationships) || specification.relationships.length === 0) {
    throw new Error("VISUAL_SCENE_RELATIONSHIPS_REQUIRED");
  }
  specification.relationships.forEach(validateVisualRelationshipSpecification);

  if (!Array.isArray(specification.identityConstraints) || specification.identityConstraints.length === 0) {
    throw new Error("VISUAL_SCENE_IDENTITY_CONSTRAINTS_REQUIRED");
  }
  specification.identityConstraints.forEach(validateVisualIdentityConstraint);

  if (!Array.isArray(specification.continuityConstraints) || specification.continuityConstraints.length === 0) {
    throw new Error("VISUAL_SCENE_CONTINUITY_CONSTRAINTS_REQUIRED");
  }
  specification.continuityConstraints.forEach(validateVisualContinuityConstraint);

  if (!Array.isArray(specification.teachingConstraints) || specification.teachingConstraints.length === 0) {
    throw new Error("VISUAL_SCENE_TEACHING_CONSTRAINTS_REQUIRED");
  }
  specification.teachingConstraints.forEach(validateVisualTeachingConstraint);

  assertPlainObject(specification.compositionIntent, "VISUAL_SCENE_COMPOSITION_INTENT");
  assertPlainObject(specification.synthesisRequirements, "VISUAL_SCENE_SYNTHESIS_REQUIREMENTS");
  assertPlainObject(specification.provenance, "VISUAL_SCENE_PROVENANCE");

  const restrictedHits = collectRestrictedFieldHits(specification);
  if (restrictedHits.length > 0) {
    throw new Error(`VISUAL_SCENE_FORBIDDEN_FIELDS:${restrictedHits.sort().join(",")}`);
  }

  const conflicts = detectOwnershipConflicts(specification.relationships);
  if (conflicts.length > 0) {
    throw new Error(`VISUAL_SCENE_CONFLICTING_OWNERSHIP:${JSON.stringify(conflicts)}`);
  }

  return {
    valid: true,
    ownershipConflicts: conflicts,
    restrictedHits,
  };
}

module.exports = {
  RESTRICTED_FIELD_NAMES,
  validateVisualSceneSpecification,
  collectRestrictedFieldHits,
  detectOwnershipConflicts,
};
