"use strict";

const REVIEW_DECISIONS = Object.freeze({
  APPROVED: "APPROVED",
  REJECTED: "REJECTED",
  REGENERATE: "REGENERATE",
  PROVIDER_UPGRADE_REQUIRED: "PROVIDER_UPGRADE_REQUIRED",
});

const REVIEWER_ROLES = Object.freeze({
  CAREGIVER: "caregiver",
  ADMIN: "admin",
  CONTENT_REVIEWER: "content_reviewer",
  THERAPIST: "therapist",
  DEVELOPER: "developer",
});

const REVIEW_REASONS = Object.freeze({
  MASCOT_IDENTITY_DRIFT: "mascot_identity_drift",
  TEACHING_ACTION_UNCLEAR: "teaching_action_unclear",
  QUALITY_BELOW_TARGET: "quality_below_target",
  SENSORY_CLUTTER: "sensory_clutter",
  WRONG_ENVIRONMENT: "wrong_environment",
  MISSING_CHILD: "missing_child",
  MISSING_MASCOT: "missing_mascot",
  INCORRECT_OBJECT: "incorrect_object",
  POSTER_OR_FLASHCARD_OUTPUT: "poster_or_flashcard_output",
  TEXT_ARTIFACTS: "text_artifacts",
  VISUAL_DISTORTION: "visual_distortion",
  UNSAFE_CONTENT: "unsafe_content",
  APPROVED_FOR_PROTOTYPE: "approved_for_prototype",
  APPROVED_FOR_PRODUCTION: "approved_for_production",
  PROVIDER_QUALITY_INSUFFICIENT: "provider_quality_insufficient",
  OTHER: "other",
});

const PUBLICATION_STATUSES = Object.freeze({
  NOT_REVIEWED: "NOT_REVIEWED",
  PROTOTYPE_ONLY: "PROTOTYPE_ONLY",
  PRODUCTION_APPROVED: "PRODUCTION_APPROVED",
  REJECTED: "REJECTED",
  REGENERATION_REQUESTED: "REGENERATION_REQUESTED",
  PROVIDER_UPGRADE_REQUIRED: "PROVIDER_UPGRADE_REQUIRED",
});

module.exports = {
  REVIEW_DECISIONS,
  REVIEWER_ROLES,
  REVIEW_REASONS,
  PUBLICATION_STATUSES,
};
