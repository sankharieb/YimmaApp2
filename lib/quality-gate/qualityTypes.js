"use strict";

const QUALITY_STATUS = Object.freeze({
  PROTOTYPE: "prototype",
  PRODUCTION_CANDIDATE: "production_candidate",
  PRODUCTION_APPROVED: "production_approved",
  REJECTED: "rejected",
});

const PROVIDER_QUALITY_TIERS = Object.freeze({
  PROTOTYPE: "prototype",
  PRODUCTION: "production",
  CINEMATIC: "cinematic",
  HERO: "hero",
});

const RECOMMENDED_ACTIONS = Object.freeze({
  REVIEW_BEFORE_PUBLISH: "review_before_publish",
  PUBLISH: "publish",
  REGENERATE: "regenerate",
  PROVIDER_UPGRADE_REQUIRED: "provider_upgrade_required",
  PROTOTYPE_ONLY: "prototype_only",
});

module.exports = {
  QUALITY_STATUS,
  PROVIDER_QUALITY_TIERS,
  RECOMMENDED_ACTIONS,
};

