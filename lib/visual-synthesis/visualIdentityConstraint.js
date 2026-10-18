"use strict";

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

function createVisualIdentityConstraint(input) {
  assertPlainObject(input, "VISUAL_IDENTITY_CONSTRAINT");
  const constraint = {
    constraintId: String(input.constraintId || "").trim(),
    entityId: String(input.entityId || "").trim(),
    continuityId: input.continuityId ? String(input.continuityId).trim() : null,
    immutableTraits: Array.isArray(input.immutableTraits)
      ? [...new Set(input.immutableTraits.filter(Boolean).map((entry) => String(entry).trim()))]
      : [],
    identityAuthority: input.identityAuthority && typeof input.identityAuthority === "object"
      ? { ...input.identityAuthority }
      : {},
    sourceAuthorities: Array.isArray(input.sourceAuthorities)
      ? [...new Set(input.sourceAuthorities.filter(Boolean).map((entry) => String(entry).trim()))]
      : [],
  };

  validateVisualIdentityConstraint(constraint);
  return constraint;
}

function validateVisualIdentityConstraint(constraint) {
  assertPlainObject(constraint, "VISUAL_IDENTITY_CONSTRAINT");
  assertNonEmptyString(constraint.constraintId, "VISUAL_IDENTITY_CONSTRAINT_ID");
  assertNonEmptyString(constraint.entityId, "VISUAL_IDENTITY_CONSTRAINT_ENTITY_ID");
  if (!Array.isArray(constraint.immutableTraits) || constraint.immutableTraits.length === 0) {
    throw new Error("VISUAL_IDENTITY_IMMUTABLE_TRAITS_REQUIRED");
  }
}

module.exports = {
  createVisualIdentityConstraint,
  validateVisualIdentityConstraint,
};
