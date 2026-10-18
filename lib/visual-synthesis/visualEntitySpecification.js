"use strict";

const ENTITY_TYPES = Object.freeze({
  CHARACTER: "CHARACTER",
  OBJECT: "OBJECT",
  ENVIRONMENT: "ENVIRONMENT",
  ABSTRACT_TARGET: "ABSTRACT_TARGET",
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

function normalizeArray(value) {
  return Array.isArray(value) ? [...new Set(value.filter(Boolean).map((entry) => String(entry)))] : [];
}

function createVisualEntitySpecification(input) {
  assertPlainObject(input, "VISUAL_ENTITY_SPECIFICATION");
  const normalized = {
    entityId: String(input.entityId || "").trim(),
    entityType: String(input.entityType || "").trim(),
    displayRole: input.displayRole ? String(input.displayRole).trim() : null,
    identityAuthority: {
      ...input.identityAuthority,
    },
    requiredState: input.requiredState && typeof input.requiredState === "object" ? { ...input.requiredState } : {},
    teachingRole: input.teachingRole ? String(input.teachingRole).trim() : null,
    continuityId:
      typeof input.continuityId === "string" && input.continuityId.trim().length > 0
        ? input.continuityId.trim()
        : typeof input.identityAuthority?.continuityId === "string"
          ? input.identityAuthority.continuityId.trim()
          : null,
    observableFeatures: normalizeArray(input.observableFeatures),
    sourceAuthorities: normalizeArray(input.sourceAuthorities),
  };

  validateVisualEntitySpecification(normalized);
  return normalized;
}

function validateVisualEntitySpecification(entity) {
  assertPlainObject(entity, "VISUAL_ENTITY_SPECIFICATION");
  assertNonEmptyString(entity.entityId, "VISUAL_ENTITY_ID");
  assertNonEmptyString(entity.entityType, "VISUAL_ENTITY_TYPE");
  if (!Object.values(ENTITY_TYPES).includes(entity.entityType)) {
    throw new Error("VISUAL_ENTITY_TYPE_UNSUPPORTED");
  }
  assertPlainObject(entity.identityAuthority, "VISUAL_ENTITY_IDENTITY_AUTHORITY");
  if (
    !entity.identityAuthority.characterId &&
    !entity.identityAuthority.assetId &&
    !entity.identityAuthority.semanticId
  ) {
    throw new Error("VISUAL_ENTITY_IDENTITY_AUTHORITY_UNRESOLVED");
  }
  assertPlainObject(entity.requiredState, "VISUAL_ENTITY_REQUIRED_STATE");
}

module.exports = {
  ENTITY_TYPES,
  createVisualEntitySpecification,
  validateVisualEntitySpecification,
};
