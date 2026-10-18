"use strict";

const { QUALITY_STATUS, PROVIDER_QUALITY_TIERS, RECOMMENDED_ACTIONS } = require("./qualityTypes");

function mapProviderQualityTier(providerExecutionResult, providerExecutionPlan) {
  const executionMode = providerExecutionResult?.providerMetadata?.executionMode || "";
  const profileId = providerExecutionPlan?.selectedProviderProfileId || "";

  if (executionMode === "local_contract_validation" || profileId === "provider_profile_local_mock_v1") {
    return PROVIDER_QUALITY_TIERS.PROTOTYPE;
  }
  if (profileId === "provider_profile_video_v1") {
    return PROVIDER_QUALITY_TIERS.HERO;
  }
  if (profileId === "provider_profile_animation_v1" || profileId === "provider_profile_image_reference_v1") {
    return PROVIDER_QUALITY_TIERS.CINEMATIC;
  }
  if (
    executionMode === "openai_scene_image_v1" ||
    executionMode === "openai_image_v1" ||
    profileId === "provider_profile_openai_scene_image_v1" ||
    profileId === "provider_profile_openai_image_v1"
  ) {
    return PROVIDER_QUALITY_TIERS.PRODUCTION;
  }
  return PROVIDER_QUALITY_TIERS.PROTOTYPE;
}

function hasMascotReference(providerExecutionResult) {
  return Boolean(providerExecutionResult?.mediaOutputs?.[0]?.containsMascotReference);
}

function getImageKind(providerExecutionResult) {
  return providerExecutionResult?.mediaOutputs?.[0]?.kind || null;
}

function getRequestedQualityTier(providerExecutionResult, providerExecutionPlan) {
  return (
    providerExecutionResult?.providerMetadata?.characterLibrary?.qualityTier ||
    providerExecutionPlan?.characterAssetDiagnostics?.qualityTier ||
    "production"
  );
}

function buildRuleContext(providerExecutionResult, providerExecutionPlan) {
  const providerQualityTier = mapProviderQualityTier(providerExecutionResult, providerExecutionPlan);
  const requestedQualityTier = getRequestedQualityTier(providerExecutionResult, providerExecutionPlan);
  const qualityCompatibility =
    providerExecutionResult?.providerMetadata?.characterLibrary?.providerCompatibility ||
    providerExecutionPlan?.characterAssetDiagnostics?.providerCompatibility ||
    null;
  const identityValidation =
    providerExecutionResult?.providerMetadata?.characterLibrary?.identityValidation ||
    providerExecutionPlan?.characterAssetDiagnostics?.identityValidation ||
    null;

  return {
    providerQualityTier,
    requestedQualityTier,
    executionMode: providerExecutionResult?.providerMetadata?.executionMode || "unknown",
    kind: getImageKind(providerExecutionResult),
    mascotReferencePresent: hasMascotReference(providerExecutionResult),
    qualityCompatibility,
    identityValidation,
  };
}

function compareTier(left, right) {
  const order = {
    prototype: 0,
    production: 1,
    cinematic: 2,
    hero: 3,
  };
  return (order[left] ?? -1) - (order[right] ?? -1);
}

function evaluateQualityRules(providerExecutionResult, providerExecutionPlan) {
  const context = buildRuleContext(providerExecutionResult, providerExecutionPlan);
  const flags = [];
  let qualityStatus = QUALITY_STATUS.PRODUCTION_CANDIDATE;
  const isPrototypeExecution = context.executionMode === "local_contract_validation";

  if (isPrototypeExecution) {
    qualityStatus = QUALITY_STATUS.PROTOTYPE;
    flags.push("local_mock_execution");
  }

  if (!isPrototypeExecution && compareTier(context.providerQualityTier, context.requestedQualityTier) < 0) {
    qualityStatus = QUALITY_STATUS.REJECTED;
    flags.push("provider_tier_below_requested_tier");
  }

  if (!isPrototypeExecution && !context.mascotReferencePresent && context.kind === "scene_image") {
    qualityStatus = QUALITY_STATUS.REJECTED;
    flags.push("mascot_reference_missing");
  }

  if (!isPrototypeExecution && (context.identityValidation === "failed" || context.qualityCompatibility === "incompatible")) {
    qualityStatus = QUALITY_STATUS.REJECTED;
    flags.push("identity_validation_failed");
  }

  if (!isPrototypeExecution && context.executionMode === "openai_image_v1" && context.kind !== "scene_image") {
    qualityStatus = QUALITY_STATUS.REJECTED;
    flags.push("not_a_scene_image");
  }

  let requiresHumanReview = true;
  let recommendedAction = RECOMMENDED_ACTIONS.REVIEW_BEFORE_PUBLISH;

  if (qualityStatus === QUALITY_STATUS.PROTOTYPE) {
    requiresHumanReview = true;
    recommendedAction = RECOMMENDED_ACTIONS.PROTOTYPE_ONLY;
  } else if (qualityStatus === QUALITY_STATUS.REJECTED) {
    requiresHumanReview = false;
    recommendedAction =
      flags.includes("provider_tier_below_requested_tier")
        ? RECOMMENDED_ACTIONS.PROVIDER_UPGRADE_REQUIRED
        : RECOMMENDED_ACTIONS.REGENERATE;
  } else if (qualityStatus === QUALITY_STATUS.PRODUCTION_APPROVED) {
    requiresHumanReview = false;
    recommendedAction = RECOMMENDED_ACTIONS.PUBLISH;
  }

  return {
    context,
    qualityStatus,
    providerQualityTier: context.providerQualityTier,
    requiresHumanReview,
    recommendedAction,
    flags,
  };
}

module.exports = {
  mapProviderQualityTier,
  buildRuleContext,
  evaluateQualityRules,
};
