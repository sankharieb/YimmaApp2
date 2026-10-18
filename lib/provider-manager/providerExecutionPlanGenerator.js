"use strict";

const fs = require("fs");
const path = require("path");
const {
  PROVIDER_EXECUTION_PLAN_CONTRACT_NAME,
  PROVIDER_EXECUTION_PLAN_CONTRACT_VERSION,
  PROVIDER_MANAGER_PRODUCER,
  EXECUTION_STATUS,
  ELIGIBILITY_STATUS,
} = require("./types");
const { validateProviderExecutionPlan, clone } = require("./providerValidation");

function ensureDir(dirPath) {
  fs.mkdirSync(dirPath, { recursive: true });
}

function writeJson(filePath, value) {
  ensureDir(path.dirname(filePath));
  fs.writeFileSync(filePath, `${JSON.stringify(value, null, 2)}\n`);
}

function createProviderExecutionPlanGenerator(options = {}) {
  const executionPlansRoot = path.resolve(options.executionPlansRoot || path.join(process.cwd(), "data", "provider-manager", "execution-plans"));
  const fallbackPlansRoot = path.resolve(options.fallbackPlansRoot || path.join(process.cwd(), "data", "provider-manager", "fallback-plans"));
  ensureDir(executionPlansRoot);
  ensureDir(fallbackPlansRoot);

  function getExecutionPlanPath(executionPlanId) {
    return path.join(executionPlansRoot, `${executionPlanId}.json`);
  }

  function getFallbackPlanPath(fallbackPlanId) {
    return path.join(fallbackPlansRoot, `${fallbackPlanId}.json`);
  }

  function deriveExecutionStatus(selectedCandidate) {
    if (!selectedCandidate) {
      return EXECUTION_STATUS.INELIGIBLE;
    }
    if (selectedCandidate.eligibilityResult.eligibilityStatus === ELIGIBILITY_STATUS.INELIGIBLE) {
      return EXECUTION_STATUS.INELIGIBLE;
    }
    if (selectedCandidate.eligibilityResult.manualReviewRequired) {
      return EXECUTION_STATUS.REQUIRES_MANUAL_REVIEW;
    }
    if (selectedCandidate.eligibilityResult.fallbackRequired) {
      return EXECUTION_STATUS.REQUIRES_FALLBACK;
    }
    return EXECUTION_STATUS.PLANNED;
  }

  function getAdapterOverride() {
    return String(process.env.ADAPTER_OVERRIDE || "")
      .trim()
      .toLowerCase();
  }

  function getOverrideSelection(options = {}) {
    if (options.explicitSelection) {
      return clone(options.explicitSelection);
    }
    const override = getAdapterOverride();
    if (override === "openai_scene_image") {
      return {
        selectedProviderProfileId: "provider_profile_openai_scene_image_v1",
        selectedAdapterId: "openai_provider_adapter_v1",
        executionMode: "openai_scene_image_v1",
      };
    }
    if (override === "openai_image") {
      return {
        selectedProviderProfileId: "provider_profile_openai_image_v1",
        selectedAdapterId: "openai_provider_adapter_v1",
        executionMode: "openai_image_v1",
      };
    }
    if (override === "local_mock") {
      return {
        selectedProviderProfileId: "provider_profile_local_mock_v1",
        selectedAdapterId: "local_mock_provider_adapter_v1",
        executionMode: "local_contract_validation",
      };
    }
    return null;
  }

  function selectCandidate(rankedCandidates, options = {}) {
    const overrideSelection = getOverrideSelection(options);
    if (!overrideSelection) {
      return rankedCandidates[0] || null;
    }
    return (
      rankedCandidates.find(
        (candidate) => candidate.profile.profileId === overrideSelection.selectedProviderProfileId
      ) || rankedCandidates[0] || null
    );
  }

  function generateProviderExecutionPlan(renderPlan, renderRequest, capabilityResolution, rankedCandidates, fallbackPlan, options = {}) {
    const selectedCandidate = selectCandidate(rankedCandidates, options);
    const createdAt = new Date().toISOString();
    const providerExecutionPlanId = `${renderPlan.renderPlanId}_provider_execution_${Date.now()}`;
    const overrideSelection = getOverrideSelection(options);
    const selectedProviderProfileId =
      overrideSelection?.selectedProviderProfileId ||
      (selectedCandidate ? selectedCandidate.profile.profileId : null);
    const selectedAdapterId =
      overrideSelection?.selectedAdapterId ||
      selectedCandidate?.profile?.metadata?.adapterId ||
      (selectedCandidate?.profile?.profileId === "provider_profile_local_mock_v1"
        ? "local_mock_provider_adapter_v1"
        : null);
    const executionMode =
      overrideSelection?.executionMode ||
      selectedCandidate?.profile?.metadata?.executionMode ||
      (selectedAdapterId === "openai_provider_adapter_v1" ? "openai_image_v1" : "local_contract_validation");
    const characterContext = selectedCandidate?.characterContext || null;
    const executionPlan = validateProviderExecutionPlan({
      contractName: PROVIDER_EXECUTION_PLAN_CONTRACT_NAME,
      contractVersion: PROVIDER_EXECUTION_PLAN_CONTRACT_VERSION,
      producedAt: createdAt,
      producer: PROVIDER_MANAGER_PRODUCER,
      providerExecutionPlanId,
      renderPlanId: renderPlan.renderPlanId,
      renderRequestId: renderRequest.renderRequestId,
      selectedProviderProfileId,
      selectedAdapterId,
      executionMode,
      requiredCapabilities: capabilityResolution.requiredCapabilities,
      matchedCapabilities: selectedCandidate ? selectedCandidate.eligibilityResult.matchedCapabilities : [],
      missingCapabilities: selectedCandidate ? selectedCandidate.eligibilityResult.missingCapabilities : capabilityResolution.requiredCapabilities,
      eligibilityResult: selectedCandidate
        ? selectedCandidate.eligibilityResult
        : {
            eligible: false,
            eligibilityStatus: ELIGIBILITY_STATUS.INELIGIBLE,
            reasons: ["No eligible provider profiles were available."],
            matchedCapabilities: [],
            missingCapabilities: capabilityResolution.requiredCapabilities,
            unsupportedSafetyCapabilities: capabilityResolution.safetyCriticalCapabilities,
            mediaTypeSupported: false,
            fallbackRequired: true,
            manualReviewRequired: false,
          },
      rankingReason: selectedCandidate ? selectedCandidate.rankingReason : "No eligible provider profile ranked for this request.",
      fallbackPlan,
      executionStatus: deriveExecutionStatus(selectedCandidate),
      createdAt,
      characterRenderProfile: characterContext ? characterContext.renderProfile : null,
      characterAssetDiagnostics: characterContext
        ? {
            characterId: characterContext.diagnostics.characterId,
            assetVersion: characterContext.diagnostics.assetVersion,
            qualityTier: characterContext.diagnostics.qualityTier,
            providerCompatibility: characterContext.diagnostics.providerCompatibility,
            identityValidation: characterContext.diagnostics.identityValidation,
            canonicalAssetHash: characterContext.diagnostics.canonicalAssetHash,
            approvedReferences: characterContext.diagnostics.approvedReferences,
            providerEligibility: characterContext.diagnostics.providerEligibility,
          }
        : null,
      referencePolicy: selectedCandidate?.profile?.metadata
        ? {
            maxReferenceImages: Number.isInteger(selectedCandidate.profile.metadata.maxReferenceImages)
              ? selectedCandidate.profile.metadata.maxReferenceImages
              : null,
            multipleReferenceImages: selectedCandidate.profile.metadata.multipleReferenceImages === true,
            referencePackageVersion: selectedCandidate.profile.metadata.referencePackageVersion || null,
            implementationVersion: selectedCandidate.profile.metadata.implementationVersion || null,
          }
        : null,
      explanation: {
        summary: selectedCandidate
          ? `Selected ${selectedCandidate.profile.profileId} using deterministic capability-first ranking.`
          : "No provider profile satisfied the deterministic provider-manager rules.",
        rankedProfileIds: rankedCandidates.map((candidate) => candidate.profile.profileId),
        adapterOverride: getAdapterOverride() || null,
        sourceReferences: {
          renderPlanId: renderPlan.renderPlanId,
          renderRequestId: renderRequest.renderRequestId,
          selectedMediaType: renderPlan.selectedMediaType,
        },
      },
    });

    console.log("[YIMMA OS] ADAPTER_OVERRIDE:", getAdapterOverride() || null);
    console.log("[ProviderManager] requested override:", overrideSelection?.selectedProviderProfileId || getAdapterOverride() || null);
    console.log("[ProviderManager] selected profile:", executionPlan.selectedProviderProfileId);
    console.log("[ProviderManager] selected adapter ID:", executionPlan.selectedAdapterId || null);
    console.log("[ProviderManager] execution mode:", executionPlan.executionMode);
    console.log("[ProviderManager] required capabilities:", executionPlan.requiredCapabilities);
    console.log("[ProviderExecutionPlan] providerExecutionPlanId:", executionPlan.providerExecutionPlanId);
    console.log("[ProviderExecutionPlan] selectedProviderProfileId:", executionPlan.selectedProviderProfileId);
    console.log("[ProviderExecutionPlan] adapterId:", executionPlan.selectedAdapterId || null);
    console.log("[ProviderExecutionPlan] executionMode:", executionPlan.executionMode);
    console.log("[CharacterLibrary] character id:", executionPlan.characterAssetDiagnostics?.characterId || null);
    console.log("[CharacterLibrary] asset version:", executionPlan.characterAssetDiagnostics?.assetVersion || null);
    console.log("[CharacterLibrary] quality tier:", executionPlan.characterAssetDiagnostics?.qualityTier || null);
    console.log(
      "[CharacterLibrary] provider compatibility:",
      executionPlan.characterAssetDiagnostics?.providerCompatibility || null
    );
    console.log(
      "[CharacterLibrary] identity validation:",
      executionPlan.characterAssetDiagnostics?.identityValidation || null
    );
    console.log(
      "[CharacterLibrary] canonical asset hash:",
      executionPlan.characterAssetDiagnostics?.canonicalAssetHash || null
    );
    console.log(
      "[CharacterLibrary] approved references:",
      executionPlan.characterAssetDiagnostics?.approvedReferences || []
    );
    console.log(
      "[CharacterLibrary] provider eligibility:",
      executionPlan.characterAssetDiagnostics?.providerEligibility || null
    );

    writeJson(getExecutionPlanPath(executionPlan.providerExecutionPlanId), executionPlan);
    writeJson(getFallbackPlanPath(executionPlan.fallbackPlan.fallbackPlanId), executionPlan.fallbackPlan);
    return clone(executionPlan);
  }

  return {
    generateProviderExecutionPlan,
    getExecutionPlanPath,
    getFallbackPlanPath,
    _internal: {
      executionPlansRoot,
      fallbackPlansRoot,
    },
  };
}

module.exports = {
  createProviderExecutionPlanGenerator,
};
