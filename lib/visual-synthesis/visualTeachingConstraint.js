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

function createVisualTeachingConstraint(input) {
  assertPlainObject(input, "VISUAL_TEACHING_CONSTRAINT");
  const constraint = {
    constraintId: String(input.constraintId || "").trim(),
    teachingIntent: String(input.teachingIntent || "").trim(),
    requiredObservableFacts: Array.isArray(input.requiredObservableFacts)
      ? [...new Set(input.requiredObservableFacts.filter(Boolean).map((entry) => String(entry).trim()))]
      : [],
    primaryAttentionTarget: String(input.primaryAttentionTarget || "").trim(),
    ambiguityPolicy: String(input.ambiguityPolicy || "").trim(),
    educationalAuthority: input.educationalAuthority ? String(input.educationalAuthority).trim() : null,
  };

  validateVisualTeachingConstraint(constraint);
  return constraint;
}

function validateVisualTeachingConstraint(constraint) {
  assertPlainObject(constraint, "VISUAL_TEACHING_CONSTRAINT");
  assertNonEmptyString(constraint.constraintId, "VISUAL_TEACHING_CONSTRAINT_ID");
  assertNonEmptyString(constraint.teachingIntent, "VISUAL_TEACHING_INTENT");
  assertNonEmptyString(constraint.primaryAttentionTarget, "VISUAL_TEACHING_PRIMARY_ATTENTION_TARGET");
  assertNonEmptyString(constraint.ambiguityPolicy, "VISUAL_TEACHING_AMBIGUITY_POLICY");
  if (!Array.isArray(constraint.requiredObservableFacts) || constraint.requiredObservableFacts.length === 0) {
    throw new Error("VISUAL_TEACHING_OBSERVABLE_FACTS_REQUIRED");
  }
}

module.exports = {
  createVisualTeachingConstraint,
  validateVisualTeachingConstraint,
};
