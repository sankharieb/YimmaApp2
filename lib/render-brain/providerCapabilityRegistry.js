"use strict";

const { CAPABILITY_IDS, MEDIA_TYPES } = require("./types");

const DEFAULT_CAPABILITIES = Object.freeze([
  {
    id: "image_generation",
    category: "media",
    compatibleMediaTypes: [MEDIA_TYPES.STATIC_IMAGE, MEDIA_TYPES.IMAGE_SEQUENCE, MEDIA_TYPES.MULTIMODAL],
    safetyCritical: false,
    description: "Can create static instructional frames.",
  },
  {
    id: "animation",
    category: "media",
    compatibleMediaTypes: [MEDIA_TYPES.SHORT_ANIMATION, MEDIA_TYPES.VIDEO, MEDIA_TYPES.MULTIMODAL],
    safetyCritical: false,
    description: "Can produce time-based motion output.",
  },
  {
    id: "video",
    category: "media",
    compatibleMediaTypes: [MEDIA_TYPES.VIDEO, MEDIA_TYPES.MULTIMODAL],
    safetyCritical: false,
    description: "Can deliver continuous full-motion output.",
  },
  {
    id: "reference_character",
    category: "character",
    compatibleMediaTypes: Object.values(MEDIA_TYPES),
    safetyCritical: true,
    description: "Can condition output on approved character reference constraints.",
  },
  {
    id: "consistent_character",
    category: "character",
    compatibleMediaTypes: Object.values(MEDIA_TYPES),
    safetyCritical: true,
    description: "Can preserve Yimma identity and performance consistency across scenes.",
  },
  {
    id: "transparent_layers",
    category: "composition",
    compatibleMediaTypes: [MEDIA_TYPES.STATIC_IMAGE, MEDIA_TYPES.IMAGE_SEQUENCE, MEDIA_TYPES.SHORT_ANIMATION, MEDIA_TYPES.MULTIMODAL],
    safetyCritical: false,
    description: "Can support compositing-ready layer outputs when needed.",
  },
  {
    id: "audio",
    category: "audio",
    compatibleMediaTypes: [MEDIA_TYPES.MULTIMODAL],
    safetyCritical: false,
    description: "Can create narration or audio tracks.",
  },
  {
    id: "lip_sync",
    category: "audio",
    compatibleMediaTypes: [MEDIA_TYPES.VIDEO, MEDIA_TYPES.MULTIMODAL],
    safetyCritical: false,
    description: "Can synchronize visible speech to narration.",
  },
  {
    id: "camera_motion",
    category: "cinematic",
    compatibleMediaTypes: [MEDIA_TYPES.SHORT_ANIMATION, MEDIA_TYPES.VIDEO, MEDIA_TYPES.MULTIMODAL],
    safetyCritical: false,
    description: "Can express planned camera movement safely.",
  },
  {
    id: "scene_editing",
    category: "cinematic",
    compatibleMediaTypes: [MEDIA_TYPES.IMAGE_SEQUENCE, MEDIA_TYPES.SHORT_ANIMATION, MEDIA_TYPES.VIDEO, MEDIA_TYPES.MULTIMODAL],
    safetyCritical: false,
    description: "Can preserve scene-to-scene continuity and edits.",
  },
  {
    id: "scene_continuity",
    category: "cinematic",
    compatibleMediaTypes: [MEDIA_TYPES.IMAGE_SEQUENCE, MEDIA_TYPES.SHORT_ANIMATION, MEDIA_TYPES.VIDEO, MEDIA_TYPES.MULTIMODAL],
    safetyCritical: true,
    description: "Can maintain environment and object continuity across scenes.",
  },
  {
    id: "scene_generation",
    category: "media",
    compatibleMediaTypes: [MEDIA_TYPES.STATIC_IMAGE, MEDIA_TYPES.IMAGE_SEQUENCE, MEDIA_TYPES.MULTIMODAL],
    safetyCritical: false,
    description: "Can generate a full educational scene instead of isolated objects only.",
  },
  {
    id: "upscaling",
    category: "quality",
    compatibleMediaTypes: Object.values(MEDIA_TYPES),
    safetyCritical: false,
    description: "Can improve output resolution when required.",
  },
  {
    id: "accessibility_captions",
    category: "accessibility",
    compatibleMediaTypes: [MEDIA_TYPES.MULTIMODAL, MEDIA_TYPES.VIDEO, MEDIA_TYPES.SHORT_ANIMATION],
    safetyCritical: true,
    description: "Can preserve caption-safe accessibility output requirements.",
  },
  {
    id: "sensory_safe_output",
    category: "safety",
    compatibleMediaTypes: Object.values(MEDIA_TYPES),
    safetyCritical: true,
    description: "Can honor low-stimulation and sensory safety constraints.",
  },
  {
    id: "provenance_tracking",
    category: "audit",
    compatibleMediaTypes: Object.values(MEDIA_TYPES),
    safetyCritical: true,
    description: "Can preserve provenance and asset traceability requirements.",
  },
]);

function createProviderCapabilityRegistry(extraCapabilities = []) {
  const capabilities = new Map();
  for (const capability of DEFAULT_CAPABILITIES.concat(extraCapabilities)) {
    if (!CAPABILITY_IDS.includes(capability.id)) {
      throw new Error(`Unknown render capability id: ${capability.id}`);
    }
    capabilities.set(capability.id, Object.freeze({ ...capability }));
  }

  function listCapabilities() {
    return [...capabilities.values()];
  }

  function getCapability(capabilityId) {
    const capability = capabilities.get(capabilityId);
    if (!capability) {
      throw new Error(`Unknown render capability: ${capabilityId}`);
    }
    return capability;
  }

  function validateCapabilityIds(capabilityIds) {
    if (!Array.isArray(capabilityIds)) {
      throw new Error("capabilityIds must be an array");
    }
    return capabilityIds.map((capabilityId) => getCapability(capabilityId).id);
  }

  function listCapabilitiesForMediaType(mediaType) {
    return listCapabilities().filter((capability) => capability.compatibleMediaTypes.includes(mediaType));
  }

  return {
    listCapabilities,
    getCapability,
    validateCapabilityIds,
    listCapabilitiesForMediaType,
  };
}

module.exports = {
  createProviderCapabilityRegistry,
  DEFAULT_CAPABILITIES,
};
