"use strict";

const {
  PRODUCTION_INTEGRATED_SCENE_CAPABILITY,
  PRODUCTION_SCENE_REQUIRED_CAPABILITIES,
} = require("./productionSceneExecutionRequest");
const {
  PRODUCTION_SCENE_RENDERER_DIAGNOSTICS,
  createRendererDiagnostic,
} = require("./productionSceneRendererDiagnostics");

function clone(value) {
  return JSON.parse(JSON.stringify(value));
}

function profileCapabilities(profile) {
  return new Set([...(profile.capabilities || []), ...(profile.metadata?.productionCapabilities || [])]);
}

function evaluateProductionProfile(profile) {
  const capabilities = profileCapabilities(profile);
  const missingCapabilities = PRODUCTION_SCENE_REQUIRED_CAPABILITIES.filter((entry) => !capabilities.has(entry));
  const productionTier = profile.qualityTier === "PRODUCTION" ||
    profile.metadata?.qualityTier === "PRODUCTION" ||
    (profile.supportedQualityTiers || []).includes("PRODUCTION");
  const testOnly = profile.testOnly === true || profile.metadata?.testOnly === true;
  return {
    profileId: profile.profileId,
    eligible: missingCapabilities.length === 0 && productionTier && !testOnly,
    missingCapabilities,
    productionTier,
    testOnly,
  };
}

function createProductionSceneProviderBridge(options = {}) {
  const listProviderProfiles = options.listProviderProfiles ||
    (typeof options.providerManagerService?.listProviderProfiles === "function"
      ? () => options.providerManagerService.listProviderProfiles()
      : () => options.providerProfiles || []);
  const adapters = options.adapters || {};

  function selectProvider(executionRequest) {
    if (executionRequest.capabilityRequirements.capabilityId !== PRODUCTION_INTEGRATED_SCENE_CAPABILITY) {
      throw new Error("Production scene execution request has the wrong capability requirement.");
    }
    const evaluatedProfiles = listProviderProfiles().map((profile) => ({ profile, evaluation: evaluateProductionProfile(profile) }));
    const selected = evaluatedProfiles.find((entry) => entry.evaluation.eligible && adapters[entry.profile.profileId]);
    if (!selected) {
      return {
        ok: false,
        code: PRODUCTION_SCENE_RENDERER_DIAGNOSTICS.PROVIDER_NOT_AVAILABLE,
        selectedProviderProfileId: null,
        diagnostics: [createRendererDiagnostic(
          PRODUCTION_SCENE_RENDERER_DIAGNOSTICS.PROVIDER_NOT_AVAILABLE,
          "No provider profile with the productionIntegratedSceneV1 capability and a production adapter is available.",
          { capabilityId: PRODUCTION_INTEGRATED_SCENE_CAPABILITY, evaluatedProfiles: evaluatedProfiles.map((entry) => entry.evaluation) }
        )],
      };
    }
    return {
      ok: true,
      selectedProviderProfileId: selected.profile.profileId,
      providerProfile: clone(selected.profile),
      adapter: adapters[selected.profile.profileId],
      diagnostics: [],
    };
  }

  async function execute(executionRequest, generationSpec) {
    const selection = selectProvider(executionRequest);
    if (!selection.ok) return selection;
    const rawExecutionResult = await selection.adapter.executeIntegratedScene({
      executionRequest: clone(executionRequest),
      generationSpec: clone(generationSpec),
      providerProfile: selection.providerProfile,
    });
    return {
      ok: true,
      selectedProviderProfileId: selection.selectedProviderProfileId,
      providerCapabilityUsed: PRODUCTION_INTEGRATED_SCENE_CAPABILITY,
      rawExecutionResult,
      diagnostics: [],
    };
  }

  return { selectProvider, execute, evaluateProductionProfile };
}

function createTestOnlyProductionSceneProviderMock(overrides = {}) {
  return {
    profile: {
      profileId: "provider_profile_test_only_production_scene_mock_v1",
      capabilities: [...PRODUCTION_SCENE_REQUIRED_CAPABILITIES],
      qualityTier: "PRODUCTION",
      testOnly: true,
      metadata: { testOnly: true },
    },
    adapter: {
      testOnly: true,
      async executeIntegratedScene() {
        return {
          executionStatus: "COMPLETED",
          output: {
            repositoryRelativePath: "data/production-scene-renderer/media/test-only-scene.png",
            mimeType: "image/png",
            width: 1024,
            height: 768,
            sha256: "f".repeat(64),
          },
          executionId: "TEST_ONLY_execution",
          ...overrides,
        };
      },
    },
  };
}

module.exports = {
  evaluateProductionProfile,
  createProductionSceneProviderBridge,
  createTestOnlyProductionSceneProviderMock,
};
