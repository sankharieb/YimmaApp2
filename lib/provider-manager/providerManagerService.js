"use strict";

const fs = require("fs");
const path = require("path");
const { createProviderProfileRegistry } = require("./providerProfileRegistry");
const { createCapabilityResolver } = require("./capabilityResolver");
const { createProviderFallbackEngine } = require("./providerFallbackEngine");
const { createProviderEligibilityEngine } = require("./providerEligibilityEngine");
const { createProviderRankingEngine } = require("./providerRankingEngine");
const { createProviderExecutionPlanGenerator } = require("./providerExecutionPlanGenerator");
const { createCharacterAssetLibrary } = require("../character-library/characterAssetLibrary");
const { compareQualityTiers } = require("../character-library/characterProviderCompatibility");
const {
  validateUpstreamContracts,
  validateProviderExecutionPlan,
  validateFallbackPlan,
  clone,
} = require("./providerValidation");

function readJson(filePath, fallback) {
  if (!fs.existsSync(filePath)) {
    return clone(fallback);
  }
  return JSON.parse(fs.readFileSync(filePath, "utf8"));
}

function createProviderManagerService(options = {}) {
  const dataRoot = path.resolve(options.dataRoot || path.join(process.cwd(), "data", "provider-manager"));
  const providerProfileRegistry = options.providerProfileRegistry || createProviderProfileRegistry({
    profilesRoot: path.join(dataRoot, "profiles"),
  });
  const capabilityResolver = options.capabilityResolver || createCapabilityResolver();
  const providerFallbackEngine = options.providerFallbackEngine || createProviderFallbackEngine();
  const providerEligibilityEngine =
    options.providerEligibilityEngine || createProviderEligibilityEngine({ fallbackEngine: providerFallbackEngine });
  const providerRankingEngine = options.providerRankingEngine || createProviderRankingEngine();
  const characterAssetLibrary =
    options.characterAssetLibrary || createCharacterAssetLibrary({ projectRoot: process.cwd() });
  const providerExecutionPlanGenerator =
    options.providerExecutionPlanGenerator ||
    createProviderExecutionPlanGenerator({
      executionPlansRoot: path.join(dataRoot, "execution-plans"),
      fallbackPlansRoot: path.join(dataRoot, "fallback-plans"),
    });

  function registerProviderProfile(profile) {
    return providerProfileRegistry.registerProviderProfile(profile);
  }

  function listProviderProfiles() {
    return providerProfileRegistry.listProviderProfiles();
  }

  function getProviderProfile(profileId) {
    return providerProfileRegistry.getProviderProfile(profileId);
  }

  function isProfileEnabled(profile) {
    return profile?.metadata?.enabled !== false;
  }

  function getHighestSupportedQualityTier(profileId) {
    const characterEntry = characterAssetLibrary.getCharacter();
    const compatibility = characterEntry.providerCompatibility?.[profileId] || null;
    if (!compatibility || !Array.isArray(compatibility.supportedQualityTiers) || compatibility.supportedQualityTiers.length === 0) {
      return null;
    }
    return compatibility.supportedQualityTiers
      .slice()
      .sort((left, right) => compareQualityTiers(left, right))
      .at(-1);
  }

  function createProviderError(code, message) {
    const error = new Error(message);
    error.code = code;
    return error;
  }

  function resolveRequiredCapabilities(renderPlan, renderRequest) {
    const validated = validateUpstreamContracts(renderPlan, renderRequest);
    return capabilityResolver.resolveRequiredCapabilities(validated.renderPlan, validated.renderRequest);
  }

  function findEligibleProviders(renderPlan, renderRequest) {
    const validated = validateUpstreamContracts(renderPlan, renderRequest);
    const capabilityResolution = capabilityResolver.resolveRequiredCapabilities(validated.renderPlan, validated.renderRequest);
    return providerProfileRegistry.listProviderProfiles().map((profile) => {
      const characterContext = characterAssetLibrary.buildCharacterContext({
        providerProfile: profile,
        selectedMediaType: capabilityResolution.selectedMediaType,
        adapterOverride: process.env.ADAPTER_OVERRIDE,
        requireIdentityLock: capabilityResolution.characterConsistencyRequired,
      });
      const eligibilityResult = providerEligibilityEngine.evaluateProviderEligibility(
        profile,
        capabilityResolution,
        characterContext.validationReport
      );
      return {
        profile,
        eligibilityResult,
        matchedCapabilities: eligibilityResult.matchedCapabilities,
        missingCapabilities: eligibilityResult.missingCapabilities,
        characterContext,
      };
    });
  }

  function rankEligibleProviders(renderPlan, renderRequest) {
    const validated = validateUpstreamContracts(renderPlan, renderRequest);
    const capabilityResolution = capabilityResolver.resolveRequiredCapabilities(validated.renderPlan, validated.renderRequest);
    const candidates = findEligibleProviders(validated.renderPlan, validated.renderRequest);
    return providerRankingEngine.rankEligibleProviders(candidates, capabilityResolution);
  }

  function buildExplicitSelection(profile) {
    return {
      selectedProviderProfileId: profile.profileId,
      selectedAdapterId: profile.metadata?.adapterId || null,
      executionMode:
        profile.metadata?.executionMode ||
        (profile.metadata?.adapterId === "openai_provider_adapter_v1"
          ? "openai_image_v1"
          : "local_contract_validation"),
    };
  }

  function listRegenerationProviderProfiles(renderPlan, renderRequest, options = {}) {
    const validated = validateUpstreamContracts(renderPlan, renderRequest);
    const candidates = findEligibleProviders(validated.renderPlan, validated.renderRequest);
    const originalHighestTier = options.originalProviderProfileId
      ? getHighestSupportedQualityTier(options.originalProviderProfileId)
      : null;

    return candidates
      .filter((candidate) => candidate.eligibilityResult.eligible)
      .filter((candidate) => isProfileEnabled(candidate.profile))
      .filter((candidate) => Boolean(candidate.profile.metadata?.adapterId))
      .filter((candidate) =>
        options.requireHigherQualityThanProfileId && originalHighestTier
          ? (() => {
              const candidateHighestTier = getHighestSupportedQualityTier(candidate.profile.profileId);
              return candidateHighestTier != null && compareQualityTiers(candidateHighestTier, originalHighestTier) > 0;
            })()
          : true
      )
      .map((candidate) => ({
        profileId: candidate.profile.profileId,
        adapterId: candidate.profile.metadata?.adapterId || null,
        executionMode:
          candidate.profile.metadata?.executionMode ||
          (candidate.profile.metadata?.adapterId === "openai_provider_adapter_v1"
            ? "openai_image_v1"
            : "local_contract_validation"),
        highestSupportedQualityTier: getHighestSupportedQualityTier(candidate.profile.profileId),
        supportedMediaTypes: clone(candidate.profile.supportedMediaTypes || []),
        capabilityCount: Array.isArray(candidate.profile.capabilities)
          ? candidate.profile.capabilities.length
          : 0,
      }));
  }

  function resolveRequestedProviderCandidate(renderPlan, renderRequest, capabilityResolution, options = {}) {
    if (!options.requestedProviderProfileId) {
      return null;
    }
    let profile;
    try {
      profile = providerProfileRegistry.getProviderProfile(options.requestedProviderProfileId);
    } catch (_error) {
      throw createProviderError(
        "PROVIDER_PROFILE_NOT_FOUND",
        `Requested provider profile was not found: ${options.requestedProviderProfileId}`
      );
    }
    if (!isProfileEnabled(profile)) {
      throw createProviderError(
        "PROVIDER_PROFILE_DISABLED",
        `Requested provider profile is disabled: ${profile.profileId}`
      );
    }
    const candidate = findEligibleProviders(renderPlan, renderRequest).find(
      (entry) => entry.profile.profileId === profile.profileId
    );
    if (!candidate) {
      throw createProviderError(
        "PROVIDER_PROFILE_INCOMPATIBLE",
        `Requested provider profile is not available for this render request: ${profile.profileId}`
      );
    }
    if (candidate.characterContext?.validationReport?.providerEligibility?.compatible === false) {
      throw createProviderError(
        "CHARACTER_IDENTITY_REQUIREMENTS_UNMET",
        `Requested provider profile does not satisfy character identity requirements: ${profile.profileId}`
      );
    }
    if (!candidate.eligibilityResult.eligible) {
      throw createProviderError(
        "PROVIDER_PROFILE_INCOMPATIBLE",
        `Requested provider profile is incompatible with this render request: ${profile.profileId}`
      );
    }
    if (options.requireHigherQualityThanProfileId) {
      const originalHighestTier = getHighestSupportedQualityTier(options.requireHigherQualityThanProfileId);
      const candidateHighestTier = getHighestSupportedQualityTier(profile.profileId);
      if (
        !originalHighestTier ||
        !candidateHighestTier ||
        compareQualityTiers(candidateHighestTier, originalHighestTier) <= 0
      ) {
        throw createProviderError(
          "PROVIDER_QUALITY_NOT_UPGRADED",
          `Requested provider profile does not exceed the rejected provider quality tier: ${profile.profileId}`
        );
      }
    }
    return {
      candidate,
      explicitSelection: buildExplicitSelection(profile),
    };
  }

  function generateProviderExecutionPlan(renderPlan, renderRequest, options = {}) {
    const validated = validateUpstreamContracts(renderPlan, renderRequest);
    const capabilityResolution = capabilityResolver.resolveRequiredCapabilities(validated.renderPlan, validated.renderRequest);
    const allCandidates = findEligibleProviders(validated.renderPlan, validated.renderRequest);
    const rankedCandidates = providerRankingEngine.rankEligibleProviders(
      allCandidates,
      capabilityResolution
    );
    const requestedCandidate = resolveRequestedProviderCandidate(
      validated.renderPlan,
      validated.renderRequest,
      capabilityResolution,
      options
    );
    const fallbackPlan = rankedCandidates[0]
      ? rankedCandidates[0].eligibilityResult.fallbackPlan
      : providerFallbackEngine.generateProviderFallbackPlan(capabilityResolution, "no_eligible_providers");
    return providerExecutionPlanGenerator.generateProviderExecutionPlan(
      validated.renderPlan,
      validated.renderRequest,
      capabilityResolution,
      rankedCandidates,
      fallbackPlan,
      requestedCandidate ? { explicitSelection: requestedCandidate.explicitSelection } : {}
    );
  }

  function generateProviderFallbackPlan(executionPlan, reason) {
    validateProviderExecutionPlan(executionPlan);
    return providerFallbackEngine.generateProviderFallbackPlan(
      {
        providerExecutionPlanId: executionPlan.providerExecutionPlanId,
        renderPlanId: executionPlan.renderPlanId,
        selectedMediaType: executionPlan.explanation?.sourceReferences?.selectedMediaType || "unknown",
      },
      reason
    );
  }

  function validateProviderExecutionPlanPublic(executionPlan) {
    return validateProviderExecutionPlan(executionPlan);
  }

  function explainProviderDecision(executionPlanId) {
    const planPath = providerExecutionPlanGenerator.getExecutionPlanPath(executionPlanId);
    const plan = readJson(planPath, null);
    if (!plan) {
      throw new Error(`Provider execution plan not found: ${executionPlanId}`);
    }
    const validated = validateProviderExecutionPlan(plan);
    const fallbackPath = providerExecutionPlanGenerator.getFallbackPlanPath(validated.fallbackPlan.fallbackPlanId);
    const fallbackPlan = readJson(fallbackPath, validated.fallbackPlan);
    return {
      executionPlanId: validated.providerExecutionPlanId,
      selectedProviderProfileId: validated.selectedProviderProfileId,
      executionStatus: validated.executionStatus,
      rankingReason: validated.rankingReason,
      fallbackPlan: validateFallbackPlan(fallbackPlan),
      explanation: validated.explanation,
    };
  }

    return {
      registerProviderProfile,
      listProviderProfiles,
    getProviderProfile,
    resolveRequiredCapabilities,
    findEligibleProviders,
    rankEligibleProviders,
    listRegenerationProviderProfiles,
    generateProviderExecutionPlan,
    generateProviderFallbackPlan,
    validateProviderExecutionPlan: validateProviderExecutionPlanPublic,
    explainProviderDecision,
      _internal: {
        dataRoot,
        providerProfileRegistry,
        capabilityResolver,
        providerEligibilityEngine,
        providerRankingEngine,
        providerExecutionPlanGenerator,
        providerFallbackEngine,
        characterAssetLibrary,
        getHighestSupportedQualityTier,
        isProfileEnabled,
      },
    };
}

module.exports = {
  createProviderManagerService,
};
