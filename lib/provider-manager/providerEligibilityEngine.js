"use strict";

const { ELIGIBILITY_STATUS, QUALITY_REVIEW_SUPPORT } = require("./types");
const { validateEligibilityResult } = require("./providerValidation");

function createProviderEligibilityEngine(options = {}) {
  const fallbackEngine = options.fallbackEngine;

  function evaluateProviderEligibility(profile, capabilityResolution, characterValidation = null) {
    const matchedCapabilities = capabilityResolution.requiredCapabilities.filter((capabilityId) =>
      profile.capabilities.includes(capabilityId)
    );
    const missingCapabilities = capabilityResolution.requiredCapabilities.filter(
      (capabilityId) => !profile.capabilities.includes(capabilityId)
    );
    const unsupportedSafetyCapabilities = capabilityResolution.safetyCriticalCapabilities.filter(
      (capabilityId) => !profile.capabilities.includes(capabilityId)
    );
    const mediaTypeSupported = profile.supportedMediaTypes.includes(capabilityResolution.selectedMediaType);
    const qualityReviewUnsupported =
      capabilityResolution.requiresQualityReview && profile.qualityReviewSupport === QUALITY_REVIEW_SUPPORT.NONE;
    const manualReviewRequired =
      capabilityResolution.requiresQualityReview && profile.qualityReviewSupport === QUALITY_REVIEW_SUPPORT.MANUAL_ONLY;

    let eligibilityStatus = ELIGIBILITY_STATUS.ELIGIBLE;
    const reasons = [];
    let fallbackRequired = false;

    if (!mediaTypeSupported) {
      eligibilityStatus = ELIGIBILITY_STATUS.INELIGIBLE;
      reasons.push(`Profile does not support media type ${capabilityResolution.selectedMediaType}.`);
    }

    if (unsupportedSafetyCapabilities.length > 0) {
      eligibilityStatus = ELIGIBILITY_STATUS.INELIGIBLE;
      reasons.push("Profile is missing one or more safety-critical capabilities.");
    }

    const nonCriticalMissing = missingCapabilities.filter(
      (capabilityId) => !capabilityResolution.safetyCriticalCapabilities.includes(capabilityId)
    );

    if (eligibilityStatus !== ELIGIBILITY_STATUS.INELIGIBLE && nonCriticalMissing.length > 0) {
      eligibilityStatus = ELIGIBILITY_STATUS.ELIGIBLE_WITH_FALLBACK;
      fallbackRequired = true;
      reasons.push("Profile is missing non-critical capabilities and requires fallback handling.");
    }

    if (eligibilityStatus !== ELIGIBILITY_STATUS.INELIGIBLE && qualityReviewUnsupported) {
      eligibilityStatus = ELIGIBILITY_STATUS.ELIGIBLE_WITH_FALLBACK;
      fallbackRequired = true;
      reasons.push("Profile cannot satisfy provider-level quality review support.");
    }

    if (eligibilityStatus === ELIGIBILITY_STATUS.ELIGIBLE && manualReviewRequired) {
      eligibilityStatus = ELIGIBILITY_STATUS.ELIGIBLE_WITH_FALLBACK;
      fallbackRequired = true;
      reasons.push("Profile requires manual quality review support.");
    }

    if (characterValidation && characterValidation.valid === false) {
      eligibilityStatus = ELIGIBILITY_STATUS.INELIGIBLE;
      fallbackRequired = false;
      reasons.push(...characterValidation.reasons);
    }

    const fallbackPlan =
      eligibilityStatus === ELIGIBILITY_STATUS.INELIGIBLE
        ? fallbackEngine.generateProviderFallbackPlan(capabilityResolution, !mediaTypeSupported ? "media_type_unsupported" : "no_eligible_providers")
        : fallbackRequired
          ? fallbackEngine.generateProviderFallbackPlan(
              capabilityResolution,
              qualityReviewUnsupported || manualReviewRequired ? "quality_review_unavailable" : "missing_non_critical_capability"
            )
          : fallbackEngine.generateProviderFallbackPlan(capabilityResolution, "future_provider_execution_failure");

    return validateEligibilityResult({
      eligible: eligibilityStatus !== ELIGIBILITY_STATUS.INELIGIBLE,
      eligibilityStatus,
      reasons,
      matchedCapabilities,
      missingCapabilities,
      unsupportedSafetyCapabilities,
      mediaTypeSupported,
      fallbackRequired,
      manualReviewRequired,
      fallbackPlan,
      characterValidation,
    });
  }

  return {
    evaluateProviderEligibility,
  };
}

module.exports = {
  createProviderEligibilityEngine,
};
