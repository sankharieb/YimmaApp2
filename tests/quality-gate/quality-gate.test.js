"use strict";

const assert = require("assert");
const { createQualityGateService } = require("../../lib/quality-gate/qualityGateService");

function createBaseResult(overrides = {}) {
  return {
    providerExecutionResultId: "provider_result_test",
    providerMetadata: {
      executionMode: "openai_scene_image_v1",
      characterLibrary: {
        qualityTier: "production",
        providerCompatibility: "compatible",
        identityValidation: "passed",
      },
    },
    mediaOutputs: [
      {
        kind: "scene_image",
        containsMascotReference: true,
      },
    ],
    ...overrides,
  };
}

function createBasePlan(overrides = {}) {
  return {
    selectedProviderProfileId: "provider_profile_openai_scene_image_v1",
    characterAssetDiagnostics: {
      qualityTier: "production",
      providerCompatibility: "compatible",
      identityValidation: "passed",
    },
    ...overrides,
  };
}

function runQualityGateTests() {
  const qualityGateService = createQualityGateService();

  {
    const assessed = qualityGateService.assess(
      createBaseResult({
        providerMetadata: { executionMode: "local_contract_validation" },
        mediaOutputs: [{ kind: null, containsMascotReference: false }],
      }),
      createBasePlan({
        selectedProviderProfileId: "provider_profile_local_mock_v1",
      })
    );
    assert.strictEqual(assessed.qualityAssessment.qualityStatus, "prototype");
    assert.strictEqual(assessed.qualityAssessment.providerQualityTier, "prototype");
    assert.strictEqual(assessed.qualityAssessment.requiresHumanReview, true);
    assert.strictEqual(assessed.qualityAssessment.recommendedAction, "prototype_only");
  }

  {
    const assessed = qualityGateService.assess(createBaseResult(), createBasePlan());
    assert.strictEqual(assessed.qualityAssessment.qualityStatus, "production_candidate");
    assert.strictEqual(assessed.qualityAssessment.providerQualityTier, "production");
    assert.strictEqual(assessed.qualityAssessment.requiresHumanReview, true);
    assert.strictEqual(assessed.qualityAssessment.recommendedAction, "review_before_publish");
  }

  {
    const assessed = qualityGateService.assess(
      createBaseResult({
        mediaOutputs: [{ kind: "scene_image", containsMascotReference: false }],
      }),
      createBasePlan()
    );
    assert.strictEqual(assessed.qualityAssessment.qualityStatus, "rejected");
    assert.strictEqual(assessed.qualityAssessment.recommendedAction, "regenerate");
  }

  {
    const assessed = qualityGateService.assess(
      createBaseResult({
        providerMetadata: {
          executionMode: "openai_scene_image_v1",
          characterLibrary: {
            qualityTier: "hero",
            providerCompatibility: "incompatible",
            identityValidation: "failed",
          },
        },
      }),
      createBasePlan({
        characterAssetDiagnostics: {
          qualityTier: "hero",
          providerCompatibility: "incompatible",
          identityValidation: "failed",
        },
      })
    );
    assert.strictEqual(assessed.qualityAssessment.qualityStatus, "rejected");
    assert.strictEqual(assessed.qualityAssessment.flags.includes("identity_validation_failed"), true);
  }

  {
    const assessed = qualityGateService.assess(
      createBaseResult({
        providerMetadata: {
          executionMode: "openai_scene_image_v1",
          characterLibrary: {
            qualityTier: "hero",
            providerCompatibility: "compatible",
            identityValidation: "passed",
          },
        },
      }),
      createBasePlan({
        selectedProviderProfileId: "provider_profile_openai_scene_image_v1",
        characterAssetDiagnostics: {
          qualityTier: "hero",
          providerCompatibility: "compatible",
          identityValidation: "passed",
        },
      })
    );
    assert.strictEqual(assessed.qualityAssessment.qualityStatus, "rejected");
    assert.strictEqual(assessed.qualityAssessment.recommendedAction, "provider_upgrade_required");
  }
}

module.exports = {
  runQualityGateTests,
};

if (require.main === module) {
  try {
    runQualityGateTests();
    console.log("Quality Gate tests PASS");
  } catch (error) {
    console.error("Quality Gate tests FAIL");
    console.error(error instanceof Error ? error.stack || error.message : error);
    process.exit(1);
  }
}

