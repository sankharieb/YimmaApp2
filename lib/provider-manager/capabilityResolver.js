"use strict";

const { createProviderCapabilityRegistry } = require("../render-brain/providerCapabilityRegistry");
const { MEDIA_TYPES } = require("../render-brain/types");
const { validateCapabilityResolution } = require("./providerValidation");

function createCapabilityResolver(options = {}) {
  const capabilityRegistry = options.capabilityRegistry || createProviderCapabilityRegistry();

  function getAdapterOverride() {
    return String(process.env.ADAPTER_OVERRIDE || "")
      .trim()
      .toLowerCase();
  }

  function getImageCompatibleCapabilityResolution(renderPlan, renderRequest) {
    const requiredCapabilities = capabilityRegistry.validateCapabilityIds(
      ["image_generation", "consistent_character", "reference_character", "sensory_safe_output", "provenance_tracking"]
    );
    const optionalCapabilities = capabilityRegistry.validateCapabilityIds([
      "transparent_layers",
      "upscaling",
    ]);
    const safetyCriticalCapabilities = requiredCapabilities.filter(
      (capabilityId) => capabilityRegistry.getCapability(capabilityId).safetyCritical
    );

    return {
      renderPlanId: renderPlan.renderPlanId,
      renderRequestId: renderRequest.renderRequestId,
      selectedMediaType: MEDIA_TYPES.STATIC_IMAGE,
      requestMediaType: renderRequest.mediaType,
      requiredCapabilities,
      optionalCapabilities,
      safetyCriticalCapabilities,
      characterConsistencyRequired: true,
      requiresQualityReview: Boolean(
        renderPlan.qualityRequirements && Object.keys(renderPlan.qualityRequirements).length > 0
      ),
    };
  }

  function getSceneImageCapabilityResolution(renderPlan, renderRequest) {
    const requiredCapabilities = capabilityRegistry.validateCapabilityIds(
      ["image_generation", "scene_generation", "consistent_character", "reference_character", "sensory_safe_output", "provenance_tracking"]
    );
    const optionalCapabilities = capabilityRegistry.validateCapabilityIds([
      "transparent_layers",
      "upscaling",
    ]);
    const safetyCriticalCapabilities = requiredCapabilities.filter(
      (capabilityId) => capabilityRegistry.getCapability(capabilityId).safetyCritical
    );

    return {
      renderPlanId: renderPlan.renderPlanId,
      renderRequestId: renderRequest.renderRequestId,
      selectedMediaType: MEDIA_TYPES.STATIC_IMAGE,
      requestMediaType: renderRequest.mediaType,
      requiredCapabilities,
      optionalCapabilities,
      safetyCriticalCapabilities,
      characterConsistencyRequired: true,
      requiresQualityReview: Boolean(
        renderPlan.qualityRequirements && Object.keys(renderPlan.qualityRequirements).length > 0
      ),
    };
  }

  function resolveRequiredCapabilities(renderPlan, renderRequest) {
    if (getAdapterOverride() === "openai_image") {
      return validateCapabilityResolution(
        getImageCompatibleCapabilityResolution(renderPlan, renderRequest)
      );
    }
    if (getAdapterOverride() === "openai_scene_image") {
      return validateCapabilityResolution(
        getSceneImageCapabilityResolution(renderPlan, renderRequest)
      );
    }

    const requiredCapabilities = capabilityRegistry.validateCapabilityIds(
      renderPlan.capabilityRequirements?.requiredCapabilities || []
    );
    const optionalCapabilities = capabilityRegistry.validateCapabilityIds(
      renderPlan.capabilityRequirements?.optionalCapabilities || []
    );
    const safetyCriticalCapabilities = requiredCapabilities.filter(
      (capabilityId) => capabilityRegistry.getCapability(capabilityId).safetyCritical
    );

    const resolution = {
      renderPlanId: renderPlan.renderPlanId,
      renderRequestId: renderRequest.renderRequestId,
      selectedMediaType: renderPlan.selectedMediaType,
      requestMediaType: renderRequest.mediaType,
      requiredCapabilities,
      optionalCapabilities,
      safetyCriticalCapabilities,
      characterConsistencyRequired:
        requiredCapabilities.includes("consistent_character") || requiredCapabilities.includes("reference_character"),
      requiresQualityReview: Boolean(renderPlan.qualityRequirements && Object.keys(renderPlan.qualityRequirements).length > 0),
    };

    return validateCapabilityResolution(resolution);
  }

  return {
    resolveRequiredCapabilities,
  };
}

module.exports = {
  createCapabilityResolver,
};
