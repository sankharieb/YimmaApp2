"use strict";

const { MEDIA_TYPES } = require("./types");

function unique(values) {
  return [...new Set(values)];
}

function deriveCapabilityRequirements(mediaType, directionBlueprint, characterPerformance) {
  const sceneCount = characterPerformance.scenePerformances.length;
  const required = ["consistent_character", "reference_character", "sensory_safe_output", "provenance_tracking"];
  const optional = ["upscaling"];

  if (mediaType === MEDIA_TYPES.STATIC_IMAGE) {
    required.push("image_generation");
  }

  if (mediaType === MEDIA_TYPES.IMAGE_SEQUENCE) {
    required.push("image_generation", "scene_continuity");
    optional.push("scene_editing");
  }

  if (mediaType === MEDIA_TYPES.SHORT_ANIMATION) {
    required.push("animation", "scene_continuity", "transparent_layers");
    optional.push("camera_motion", "scene_editing");
  }

  if (mediaType === MEDIA_TYPES.VIDEO) {
    required.push("video", "animation", "scene_continuity", "camera_motion");
    optional.push("lip_sync", "scene_editing");
  }

  if (mediaType === MEDIA_TYPES.MULTIMODAL) {
    required.push("animation", "audio", "accessibility_captions", "scene_continuity");
    optional.push("video", "lip_sync", "camera_motion", "scene_editing");
  }

  const continuityRequiresMotion = (directionBlueprint.continuityPlan?.cameraContinuity || []).length > 0;
  if (continuityRequiresMotion && !required.includes("camera_motion") && sceneCount > 1) {
    optional.push("camera_motion");
  }

  return {
    requiredCapabilities: unique(required),
    optionalCapabilities: unique(optional.filter((capabilityId) => !required.includes(capabilityId))),
  };
}

function matchCapabilities({
  mediaType,
  directionBlueprint,
  characterPerformance,
  capabilityRegistry,
  availableCapabilityIds = null,
}) {
  const { requiredCapabilities, optionalCapabilities } = deriveCapabilityRequirements(
    mediaType,
    directionBlueprint,
    characterPerformance
  );
  const available = availableCapabilityIds
    ? capabilityRegistry.validateCapabilityIds(availableCapabilityIds)
    : capabilityRegistry.listCapabilitiesForMediaType(mediaType).map((entry) => entry.id);
  const availableSet = new Set(available);
  const missingRequired = requiredCapabilities.filter((capabilityId) => !availableSet.has(capabilityId));
  const missingOptional = optionalCapabilities.filter((capabilityId) => !availableSet.has(capabilityId));
  const satisfiedRequired = requiredCapabilities.length - missingRequired.length;
  const matchConfidence = requiredCapabilities.length === 0 ? 1 : satisfiedRequired / requiredCapabilities.length;

  return {
    mediaType,
    requiredCapabilities,
    optionalCapabilities,
    availableCapabilities: available,
    missingRequiredCapabilities: missingRequired,
    missingOptionalCapabilities: missingOptional,
    matchConfidence,
    matchReason:
      missingRequired.length === 0
        ? "Available capabilities satisfy all safety-critical render requirements."
        : `Missing required capabilities: ${missingRequired.join(", ")}`,
  };
}

module.exports = {
  deriveCapabilityRequirements,
  matchCapabilities,
};
