"use strict";

const fs = require("fs");
const path = require("path");
const { MEDIA_TYPES } = require("../render-brain/types");
const { QUALITY_REVIEW_SUPPORT } = require("./types");
const { validateProviderProfile, clone } = require("./providerValidation");

function ensureDir(dirPath) {
  fs.mkdirSync(dirPath, { recursive: true });
}

function readJson(filePath, fallback) {
  if (!fs.existsSync(filePath)) {
    return clone(fallback);
  }
  return JSON.parse(fs.readFileSync(filePath, "utf8"));
}

function writeJson(filePath, value) {
  ensureDir(path.dirname(filePath));
  fs.writeFileSync(filePath, `${JSON.stringify(value, null, 2)}\n`);
}

function buildDefaultProfiles() {
  const createdAt = "2026-06-28T00:00:00.000Z";
  const profiles = [
    {
      profileId: "provider_profile_image_reference_v1",
      profileVersion: "1.0.0",
      createdAt,
      supportedMediaTypes: [MEDIA_TYPES.STATIC_IMAGE, MEDIA_TYPES.IMAGE_SEQUENCE],
      capabilities: [
        "image_generation",
        "reference_character",
        "consistent_character",
        "transparent_layers",
        "upscaling",
        "sensory_safe_output",
        "provenance_tracking",
        "quality_review",
      ],
      qualityReviewSupport: QUALITY_REVIEW_SUPPORT.NATIVE,
      fallbackComplexity: 1,
      metadata: {
        profileRole: "reference_image_generation",
      },
    },
    {
      profileId: "provider_profile_animation_v1",
      profileVersion: "1.0.0",
      createdAt,
      supportedMediaTypes: [MEDIA_TYPES.SHORT_ANIMATION, MEDIA_TYPES.IMAGE_SEQUENCE],
      capabilities: [
        "animation",
        "reference_character",
        "consistent_character",
        "transparent_layers",
        "camera_motion",
        "scene_editing",
        "scene_continuity",
        "accessibility_captions",
        "sensory_safe_output",
        "provenance_tracking",
        "quality_review",
      ],
      qualityReviewSupport: QUALITY_REVIEW_SUPPORT.NATIVE,
      fallbackComplexity: 1,
      metadata: {
        profileRole: "time_based_animation",
      },
    },
    {
      profileId: "provider_profile_video_v1",
      profileVersion: "1.0.0",
      createdAt,
      supportedMediaTypes: [MEDIA_TYPES.VIDEO, MEDIA_TYPES.MULTIMODAL],
      capabilities: [
        "video",
        "animation",
        "reference_character",
        "consistent_character",
        "audio",
        "lip_sync",
        "camera_motion",
        "scene_editing",
        "scene_continuity",
        "accessibility_captions",
        "sensory_safe_output",
        "provenance_tracking",
        "quality_review",
      ],
      qualityReviewSupport: QUALITY_REVIEW_SUPPORT.NATIVE,
      fallbackComplexity: 2,
      metadata: {
        profileRole: "full_video_generation",
      },
    },
    {
      profileId: "provider_profile_local_mock_v1",
      profileVersion: "1.0.0",
      createdAt,
      supportedMediaTypes: [MEDIA_TYPES.STATIC_IMAGE],
      capabilities: [
        "image_generation",
        "sensory_safe_output",
        "provenance_tracking",
      ],
      qualityReviewSupport: QUALITY_REVIEW_SUPPORT.MANUAL_ONLY,
      fallbackComplexity: 4,
      metadata: {
        profileRole: "deterministic_local_placeholder",
      },
    },
  ];
  if (process.env.OPENAI_API_KEY && String(process.env.OPENAI_ADAPTER_ENABLED || "true").toLowerCase() !== "false") {
    profiles.push({
      profileId: "provider_profile_openai_image_v1",
      profileVersion: "1.0.0",
      createdAt,
      supportedMediaTypes: [MEDIA_TYPES.STATIC_IMAGE, MEDIA_TYPES.IMAGE_SEQUENCE],
      capabilities: [
        "image_generation",
        "reference_character",
        "consistent_character",
        "transparent_layers",
        "upscaling",
        "sensory_safe_output",
        "provenance_tracking",
        "quality_review",
      ],
      qualityReviewSupport: QUALITY_REVIEW_SUPPORT.NATIVE,
      fallbackComplexity: 1,
      metadata: {
        profileRole: "openai_image_generation",
        adapterId: "openai_provider_adapter_v1",
        image: true,
        video: false,
        audio: false,
        referenceImageInput: true,
        multipleReferenceImages: true,
        maxReferenceImages: 4,
        costTier: "standard",
        priority: 1,
      },
    });
    profiles.push({
      profileId: "provider_profile_openai_scene_image_v1",
      profileVersion: "1.0.0",
      createdAt,
      supportedMediaTypes: [MEDIA_TYPES.STATIC_IMAGE, MEDIA_TYPES.IMAGE_SEQUENCE],
      capabilities: [
        "image_generation",
        "scene_generation",
        "reference_character",
        "consistent_character",
        "transparent_layers",
        "upscaling",
        "sensory_safe_output",
        "provenance_tracking",
        "quality_review",
      ],
      qualityReviewSupport: QUALITY_REVIEW_SUPPORT.NATIVE,
      fallbackComplexity: 1,
      metadata: {
        profileRole: "openai_scene_image_generation",
        adapterId: "openai_provider_adapter_v1",
        executionMode: "openai_scene_image_v1",
        image: true,
        video: false,
        audio: false,
        referenceImageInput: true,
        multipleReferenceImages: true,
        maxReferenceImages: 4,
        costTier: "standard",
        priority: 1,
      },
    });
    profiles.push({
      profileId: "provider_profile_openai_lesson_integrated_scene_v1",
      profileVersion: "1.0.0",
      createdAt,
      supportedMediaTypes: [MEDIA_TYPES.STATIC_IMAGE, MEDIA_TYPES.IMAGE_SEQUENCE],
      capabilities: [
        "image_generation",
        "scene_generation",
        "reference_character",
        "consistent_character",
        "transparent_layers",
        "upscaling",
        "sensory_safe_output",
        "provenance_tracking",
        "quality_review",
      ],
      qualityReviewSupport: QUALITY_REVIEW_SUPPORT.NATIVE,
      fallbackComplexity: 1,
      metadata: {
        profileRole: "openai_lesson_integrated_scene_generation",
        adapterId: "openai_provider_adapter_v1",
        executionMode: "openai_scene_image_v1",
        image: true,
        video: false,
        audio: false,
        referenceImageInput: true,
        multipleReferenceImages: true,
        maxReferenceImages: 16,
        referencePackageVersion: "yimma_learner_integrated_reference_package_v1",
        implementationVersion: "phase_2_10_learner_continuity_v1",
        costTier: "standard",
        priority: 1,
      },
    });
  }
  return profiles;
}

function createProviderProfileRegistry(options = {}) {
  const profilesRoot = path.resolve(options.profilesRoot || path.join(process.cwd(), "data", "provider-manager", "profiles"));
  ensureDir(profilesRoot);

  function getProfilePath(profileId) {
    return path.join(profilesRoot, `${profileId}.json`);
  }

  function seedDefaultProfiles() {
    for (const profile of buildDefaultProfiles()) {
      if (!fs.existsSync(getProfilePath(profile.profileId))) {
        writeJson(getProfilePath(profile.profileId), validateProviderProfile(profile));
      }
    }
  }

  function listProviderProfiles() {
    seedDefaultProfiles();
    return fs
      .readdirSync(profilesRoot)
      .filter((entry) => entry.endsWith(".json"))
      .map((fileName) => validateProviderProfile(readJson(path.join(profilesRoot, fileName), {})))
      .sort((left, right) => left.profileId.localeCompare(right.profileId));
  }

  function getProviderProfile(profileId) {
    seedDefaultProfiles();
    const profile = readJson(getProfilePath(profileId), null);
    if (!profile) {
      throw new Error(`Provider profile not found: ${profileId}`);
    }
    return validateProviderProfile(profile);
  }

  function registerProviderProfile(profile) {
    seedDefaultProfiles();
    const validated = validateProviderProfile(profile);
    if (fs.existsSync(getProfilePath(validated.profileId))) {
      throw new Error(`Provider profile already exists: ${validated.profileId}`);
    }
    writeJson(getProfilePath(validated.profileId), validated);
    return clone(validated);
  }

  return {
    registerProviderProfile,
    listProviderProfiles,
    getProviderProfile,
    _internal: {
      profilesRoot,
      seedDefaultProfiles,
    },
  };
}

module.exports = {
  createProviderProfileRegistry,
  buildDefaultProfiles,
};
