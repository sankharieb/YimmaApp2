"use strict";

const { ELIGIBILITY_STATUS, QUALITY_REVIEW_SUPPORT } = require("./types");

function createProviderRankingEngine() {
  function getAdapterOverride() {
    return String(process.env.ADAPTER_OVERRIDE || "")
      .trim()
      .toLowerCase();
  }

  function getOverrideProfileId() {
    const override = getAdapterOverride();
    if (override === "openai_scene_image") {
      return "provider_profile_openai_scene_image_v1";
    }
    if (override === "openai_image") {
      return "provider_profile_openai_image_v1";
    }
    if (override === "local_mock") {
      return "provider_profile_local_mock_v1";
    }
    return null;
  }

  function buildRankTuple(candidate, capabilityResolution) {
    const overrideProfileId = getOverrideProfileId();
    const overrideMatch = overrideProfileId === candidate.profile.profileId ? 1 : 0;
    const fullCapabilityMatch = candidate.missingCapabilities.length === 0 ? 1 : 0;
    const characterConsistencySupport =
      candidate.profile.capabilities.includes("consistent_character") &&
      (!capabilityResolution.characterConsistencyRequired || candidate.profile.capabilities.includes("reference_character"))
        ? 1
        : 0;
    const mediaTypeFit = candidate.profile.supportedMediaTypes.includes(capabilityResolution.selectedMediaType) ? 1 : 0;
    const qualityReviewSupport = candidate.profile.qualityReviewSupport === QUALITY_REVIEW_SUPPORT.NATIVE ? 1 : 0;
    const fallbackComplexity = candidate.profile.fallbackComplexity;

    return [
      overrideMatch,
      fullCapabilityMatch,
      characterConsistencySupport,
      mediaTypeFit,
      qualityReviewSupport,
      -fallbackComplexity,
      candidate.profile.profileId,
    ];
  }

  function compareTuples(left, right) {
    for (let index = 0; index < left.length - 1; index += 1) {
      if (left[index] === right[index]) {
        continue;
      }
      return right[index] - left[index];
    }
    return String(left[left.length - 1]).localeCompare(String(right[right.length - 1]));
  }

  function rankEligibleProviders(candidates, capabilityResolution) {
    return candidates
      .filter((candidate) => candidate.eligibilityResult.eligibilityStatus !== ELIGIBILITY_STATUS.INELIGIBLE)
      .map((candidate) => {
        const tuple = buildRankTuple(candidate, capabilityResolution);
        const overrideProfileId = getOverrideProfileId();
        return {
          ...candidate,
          rankTuple: tuple,
          rankingReason: [
            tuple[0] ? `adapter override matched ${candidate.profile.profileId}` : overrideProfileId ? `adapter override preferred ${overrideProfileId}` : "no adapter override",
            tuple[1] ? "full capability match" : "fallback-capable match",
            tuple[2] ? "character consistency supported" : "character consistency limited",
            tuple[3] ? "media type supported" : "media type downgraded",
            tuple[4] ? "native quality review support" : "manual quality review path",
            `fallback complexity ${candidate.profile.fallbackComplexity}`,
          ].join("; "),
        };
      })
      .sort((left, right) => compareTuples(left.rankTuple, right.rankTuple))
      .map((candidate, index) => ({
        ...candidate,
        rank: index + 1,
      }));
  }

  return {
    rankEligibleProviders,
  };
}

module.exports = {
  createProviderRankingEngine,
};
