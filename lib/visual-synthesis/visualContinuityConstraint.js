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

function createVisualContinuityConstraint(input) {
  assertPlainObject(input, "VISUAL_CONTINUITY_CONSTRAINT");
  const constraint = {
    constraintId: String(input.constraintId || "").trim(),
    entityId: String(input.entityId || "").trim(),
    continuityId: String(input.continuityId || "").trim(),
    continuityScope: Array.isArray(input.continuityScope)
      ? [...new Set(input.continuityScope.filter(Boolean).map((entry) => String(entry).trim()))]
      : [],
    sourceAuthority: input.sourceAuthority ? String(input.sourceAuthority).trim() : null,
  };

  validateVisualContinuityConstraint(constraint);
  return constraint;
}

function validateVisualContinuityConstraint(constraint) {
  assertPlainObject(constraint, "VISUAL_CONTINUITY_CONSTRAINT");
  assertNonEmptyString(constraint.constraintId, "VISUAL_CONTINUITY_CONSTRAINT_ID");
  assertNonEmptyString(constraint.entityId, "VISUAL_CONTINUITY_CONSTRAINT_ENTITY_ID");
  assertNonEmptyString(constraint.continuityId, "VISUAL_CONTINUITY_ID");
  if (!Array.isArray(constraint.continuityScope) || constraint.continuityScope.length === 0) {
    throw new Error("VISUAL_CONTINUITY_SCOPE_REQUIRED");
  }
}

module.exports = {
  createVisualContinuityConstraint,
  validateVisualContinuityConstraint,
};
