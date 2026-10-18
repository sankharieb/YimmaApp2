"use strict";

const {
  REVIEW_DECISIONS,
  REVIEWER_ROLES,
  REVIEW_REASONS,
} = require("./reviewTypes");

function assert(condition, message) {
  if (!condition) {
    throw new Error(message);
  }
}

function isPlainObject(value) {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}

function normalizeReasons(reasons) {
  if (reasons == null) {
    return [];
  }
  assert(Array.isArray(reasons), "reasons must be an array when provided");
  const normalized = [...new Set(reasons.map((entry) => String(entry || "").trim()).filter(Boolean))];
  normalized.forEach((reason) => {
    assert(
      Object.values(REVIEW_REASONS).includes(reason),
      `Invalid review reason: ${reason}`
    );
  });
  return normalized;
}

function validateReviewInput(input) {
  assert(isPlainObject(input), "review input must be a plain object");
  assert(typeof input.reviewerId === "string" && input.reviewerId.trim().length > 0, "reviewerId must be a non-empty string");
  assert(
    typeof input.reviewerRole === "string" && Object.values(REVIEWER_ROLES).includes(input.reviewerRole.trim()),
    "reviewerRole must be a valid reviewer role"
  );
  assert(
    typeof input.decision === "string" && Object.values(REVIEW_DECISIONS).includes(input.decision.trim()),
    "decision must be a valid review decision"
  );
  if (input.notes != null) {
    assert(typeof input.notes === "string", "notes must be a string when provided");
  }

  const decision = input.decision.trim();
  const reasons = normalizeReasons(input.reasons);

  if (
    decision === REVIEW_DECISIONS.REJECTED ||
    decision === REVIEW_DECISIONS.REGENERATE ||
    decision === REVIEW_DECISIONS.PROVIDER_UPGRADE_REQUIRED
  ) {
    assert(reasons.length > 0, `${decision} requires at least one review reason`);
  }

  if (decision === REVIEW_DECISIONS.APPROVED) {
    const approvedForPrototype = reasons.includes(REVIEW_REASONS.APPROVED_FOR_PROTOTYPE);
    const approvedForProduction = reasons.includes(REVIEW_REASONS.APPROVED_FOR_PRODUCTION);
    assert(
      approvedForPrototype || approvedForProduction,
      "APPROVED requires approved_for_prototype or approved_for_production"
    );
    assert(
      !(approvedForPrototype && approvedForProduction),
      "APPROVED cannot include both approved_for_prototype and approved_for_production"
    );
  }

  return {
    reviewerId: input.reviewerId.trim(),
    reviewerRole: input.reviewerRole.trim(),
    decision,
    reasons,
    notes: typeof input.notes === "string" ? input.notes.trim() : "",
  };
}

module.exports = {
  validateReviewInput,
};
