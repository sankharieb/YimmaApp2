"use strict";

const { validateRenderPlan, validateRenderRequest } = require("../render-brain/validation");
const { MEDIA_TYPES } = require("../render-brain/types");
const {
  PROVIDER_EXECUTION_PLAN_CONTRACT_NAME,
  PROVIDER_EXECUTION_PLAN_CONTRACT_VERSION,
  PROVIDER_MANAGER_PRODUCER,
  EXECUTION_STATUS,
  ELIGIBILITY_STATUS,
  FALLBACK_ACTIONS,
  QUALITY_REVIEW_SUPPORT,
  PROVIDER_MANAGER_CAPABILITY_IDS,
  FORBIDDEN_PROVIDER_TERMS,
} = require("./types");

function clone(value) {
  return JSON.parse(JSON.stringify(value));
}

function assert(condition, message) {
  if (!condition) {
    throw new Error(message);
  }
}

function isPlainObject(value) {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}

function assertPlainObject(value, label) {
  assert(isPlainObject(value), `${label} must be a plain object`);
}

function assertArray(value, label) {
  assert(Array.isArray(value), `${label} must be an array`);
}

function assertNonEmptyString(value, label) {
  assert(typeof value === "string" && value.trim().length > 0, `${label} must be a non-empty string`);
}

function assertIsoDateString(value, label) {
  assert(typeof value === "string" && !Number.isNaN(Date.parse(value)), `${label} must be an ISO-compatible date string`);
}

function scanForForbiddenTerms(value, hits) {
  if (typeof value === "string") {
    const lower = value.toLowerCase();
    for (const term of FORBIDDEN_PROVIDER_TERMS) {
      if (lower.includes(term)) {
        hits.push(term);
      }
    }
    if (lower.includes("http://") || lower.includes("https://")) {
      hits.push("url");
    }
    return;
  }

  if (Array.isArray(value)) {
    value.forEach((entry) => scanForForbiddenTerms(entry, hits));
    return;
  }

  if (isPlainObject(value)) {
    for (const [key, entry] of Object.entries(value)) {
      const lowerKey = key.toLowerCase();
      assert(!lowerKey.includes("apikey"), `Provider Manager output must not include secret-bearing fields: ${key}`);
      assert(!lowerKey.includes("apiurl"), `Provider Manager output must not include API URL fields: ${key}`);
      assert(!lowerKey.includes("providerpayload"), `Provider Manager output must not include provider payload fields: ${key}`);
      assert(!lowerKey.includes("rawprompt"), `Provider Manager output must not include raw prompt fields: ${key}`);
      scanForForbiddenTerms(entry, hits);
    }
  }
}

function validateCapabilityId(capabilityId, label = "capabilityId") {
  assert(PROVIDER_MANAGER_CAPABILITY_IDS.includes(capabilityId), `${label} must be a supported provider-manager capability`);
  return capabilityId;
}

function validateCapabilityIds(capabilityIds, label = "capabilityIds") {
  assertArray(capabilityIds, label);
  return capabilityIds.map((capabilityId) => validateCapabilityId(capabilityId, `${label}[]`));
}

function validateProviderProfile(profile) {
  assertPlainObject(profile, "providerProfile");
  assertNonEmptyString(profile.profileId, "providerProfile.profileId");
  assert(/^provider_profile_[a-z0-9_]+$/.test(profile.profileId), "providerProfile.profileId must use abstract provider_profile_* naming");
  assertNonEmptyString(profile.profileVersion, "providerProfile.profileVersion");
  assertIsoDateString(profile.createdAt, "providerProfile.createdAt");
  assertArray(profile.supportedMediaTypes, "providerProfile.supportedMediaTypes");
  profile.supportedMediaTypes.forEach((mediaType) => {
    assert(Object.values(MEDIA_TYPES).includes(mediaType), `Unsupported provider profile media type: ${mediaType}`);
  });
  validateCapabilityIds(profile.capabilities, "providerProfile.capabilities");
  assert(Object.values(QUALITY_REVIEW_SUPPORT).includes(profile.qualityReviewSupport), "providerProfile.qualityReviewSupport must be valid");
  assert(Number.isInteger(profile.fallbackComplexity) && profile.fallbackComplexity >= 0, "providerProfile.fallbackComplexity must be a non-negative integer");
  if (profile.metadata != null) {
    assertPlainObject(profile.metadata, "providerProfile.metadata");
  }
  const contaminationHits = [];
  scanForForbiddenTerms(profile, contaminationHits);
  assert(contaminationHits.length === 0, `ProviderProfile contains forbidden contamination: ${[...new Set(contaminationHits)].join(", ")}`);
  return clone(profile);
}

function validateCapabilityResolution(resolution) {
  assertPlainObject(resolution, "capabilityResolution");
  assertNonEmptyString(resolution.renderPlanId, "capabilityResolution.renderPlanId");
  assertNonEmptyString(resolution.renderRequestId, "capabilityResolution.renderRequestId");
  assertNonEmptyString(resolution.selectedMediaType, "capabilityResolution.selectedMediaType");
  validateCapabilityIds(resolution.requiredCapabilities, "capabilityResolution.requiredCapabilities");
  validateCapabilityIds(resolution.optionalCapabilities, "capabilityResolution.optionalCapabilities");
  validateCapabilityIds(resolution.safetyCriticalCapabilities, "capabilityResolution.safetyCriticalCapabilities");
  assert(typeof resolution.characterConsistencyRequired === "boolean", "capabilityResolution.characterConsistencyRequired must be boolean");
  assert(typeof resolution.requiresQualityReview === "boolean", "capabilityResolution.requiresQualityReview must be boolean");
  return clone(resolution);
}

function validateEligibilityResult(result) {
  assertPlainObject(result, "eligibilityResult");
  assert(Object.values(ELIGIBILITY_STATUS).includes(result.eligibilityStatus), "eligibilityResult.eligibilityStatus must be valid");
  assert(typeof result.eligible === "boolean", "eligibilityResult.eligible must be boolean");
  assertArray(result.reasons, "eligibilityResult.reasons");
  validateCapabilityIds(result.matchedCapabilities || [], "eligibilityResult.matchedCapabilities");
  validateCapabilityIds(result.missingCapabilities || [], "eligibilityResult.missingCapabilities");
  validateCapabilityIds(result.unsupportedSafetyCapabilities || [], "eligibilityResult.unsupportedSafetyCapabilities");
  assert(typeof result.mediaTypeSupported === "boolean", "eligibilityResult.mediaTypeSupported must be boolean");
  assert(typeof result.fallbackRequired === "boolean", "eligibilityResult.fallbackRequired must be boolean");
  assert(typeof result.manualReviewRequired === "boolean", "eligibilityResult.manualReviewRequired must be boolean");
  return clone(result);
}

function validateFallbackPlan(fallbackPlan) {
  assertPlainObject(fallbackPlan, "fallbackPlan");
  assertNonEmptyString(fallbackPlan.fallbackPlanId, "fallbackPlan.fallbackPlanId");
  assert(FALLBACK_ACTIONS.includes(fallbackPlan.primaryAction), "fallbackPlan.primaryAction must be valid");
  assertNonEmptyString(fallbackPlan.reason, "fallbackPlan.reason");
  assertArray(fallbackPlan.actions, "fallbackPlan.actions");
  assertArray(fallbackPlan.explanation, "fallbackPlan.explanation");
  assertIsoDateString(fallbackPlan.createdAt, "fallbackPlan.createdAt");
  const contaminationHits = [];
  scanForForbiddenTerms(fallbackPlan, contaminationHits);
  assert(contaminationHits.length === 0, `FallbackPlan contains forbidden contamination: ${[...new Set(contaminationHits)].join(", ")}`);
  return clone(fallbackPlan);
}

function validateProviderExecutionPlan(executionPlan) {
  assertPlainObject(executionPlan, "providerExecutionPlan");
  assert(executionPlan.contractName === PROVIDER_EXECUTION_PLAN_CONTRACT_NAME, `ProviderExecutionPlan.contractName must be ${PROVIDER_EXECUTION_PLAN_CONTRACT_NAME}`);
  assert(executionPlan.contractVersion === PROVIDER_EXECUTION_PLAN_CONTRACT_VERSION, `ProviderExecutionPlan.contractVersion must be ${PROVIDER_EXECUTION_PLAN_CONTRACT_VERSION}`);
  assert(executionPlan.producer === PROVIDER_MANAGER_PRODUCER, `ProviderExecutionPlan.producer must be ${PROVIDER_MANAGER_PRODUCER}`);
  assertNonEmptyString(executionPlan.providerExecutionPlanId, "providerExecutionPlan.providerExecutionPlanId");
  assertNonEmptyString(executionPlan.renderPlanId, "providerExecutionPlan.renderPlanId");
  assertNonEmptyString(executionPlan.renderRequestId, "providerExecutionPlan.renderRequestId");
  assert(executionPlan.selectedProviderProfileId === null || typeof executionPlan.selectedProviderProfileId === "string", "providerExecutionPlan.selectedProviderProfileId must be null or string");
  validateCapabilityIds(executionPlan.requiredCapabilities, "providerExecutionPlan.requiredCapabilities");
  validateCapabilityIds(executionPlan.matchedCapabilities, "providerExecutionPlan.matchedCapabilities");
  validateCapabilityIds(executionPlan.missingCapabilities, "providerExecutionPlan.missingCapabilities");
  validateEligibilityResult(executionPlan.eligibilityResult);
  assertNonEmptyString(executionPlan.rankingReason, "providerExecutionPlan.rankingReason");
  validateFallbackPlan(executionPlan.fallbackPlan);
  assert(Object.values(EXECUTION_STATUS).includes(executionPlan.executionStatus), "providerExecutionPlan.executionStatus must be valid");
  assertIsoDateString(executionPlan.createdAt, "providerExecutionPlan.createdAt");
  assertPlainObject(executionPlan.explanation, "providerExecutionPlan.explanation");
  const contaminationHits = [];
  scanForForbiddenTerms(executionPlan, contaminationHits);
  assert(contaminationHits.length === 0, `ProviderExecutionPlan contains forbidden contamination: ${[...new Set(contaminationHits)].join(", ")}`);
  return clone(executionPlan);
}

function validateUpstreamContracts(renderPlan, renderRequest) {
  return {
    renderPlan: validateRenderPlan(renderPlan),
    renderRequest: validateRenderRequest(renderRequest),
  };
}

module.exports = {
  clone,
  assert,
  isPlainObject,
  assertPlainObject,
  assertArray,
  assertNonEmptyString,
  assertIsoDateString,
  scanForForbiddenTerms,
  validateCapabilityId,
  validateCapabilityIds,
  validateProviderProfile,
  validateCapabilityResolution,
  validateEligibilityResult,
  validateFallbackPlan,
  validateProviderExecutionPlan,
  validateUpstreamContracts,
};
