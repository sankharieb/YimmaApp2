"use strict";

const { MEDIA_TYPES } = require("./types");

const DOWNGRADE_PATH = Object.freeze({
  [MEDIA_TYPES.MULTIMODAL]: MEDIA_TYPES.SHORT_ANIMATION,
  [MEDIA_TYPES.VIDEO]: MEDIA_TYPES.SHORT_ANIMATION,
  [MEDIA_TYPES.SHORT_ANIMATION]: MEDIA_TYPES.IMAGE_SEQUENCE,
  [MEDIA_TYPES.IMAGE_SEQUENCE]: MEDIA_TYPES.STATIC_IMAGE,
  [MEDIA_TYPES.STATIC_IMAGE]: null,
});

function generateFallbackPlan({ mediaType, capabilityMatch }) {
  const downgradeTarget = DOWNGRADE_PATH[mediaType] || null;
  const safetyMissing = capabilityMatch.missingRequiredCapabilities.filter((capabilityId) =>
    ["consistent_character", "reference_character", "sensory_safe_output", "provenance_tracking"].includes(capabilityId)
  );

  let primaryAction = "proceed";
  let manualReviewRequired = false;
  if (safetyMissing.length > 0) {
    primaryAction = "manual_review";
    manualReviewRequired = true;
  } else if (capabilityMatch.missingRequiredCapabilities.length > 0 && downgradeTarget) {
    primaryAction = "downgrade_media_type";
  }

  return {
    triggerConditions: [
      "capability_unavailable",
      "quality_failed",
      "timeout",
      "interrupted",
      "manual_review",
    ],
    primaryAction,
    downgradeTarget,
    retryPolicy: {
      retrySamePath: false,
      maxRetries: 0,
    },
    manualReviewRequired,
    explanation:
      primaryAction === "manual_review"
        ? `Safety-critical capabilities are unavailable: ${safetyMissing.join(", ")}`
        : primaryAction === "downgrade_media_type"
          ? `Missing capabilities require deterministic downgrade from ${mediaType} to ${downgradeTarget}.`
          : "Current capability set is sufficient for the planned media type.",
  };
}

module.exports = {
  generateFallbackPlan,
};
