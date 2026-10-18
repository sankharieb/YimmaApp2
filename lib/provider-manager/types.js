"use strict";

const PROVIDER_MANAGER_VERSION = "1.0.0";
const PROVIDER_EXECUTION_PLAN_CONTRACT_NAME = "ProviderExecutionPlan";
const PROVIDER_EXECUTION_PLAN_CONTRACT_VERSION = "1.0.0";
const PROVIDER_MANAGER_PRODUCER = "provider_manager";

const EXECUTION_STATUS = Object.freeze({
  PLANNED: "PLANNED",
  INELIGIBLE: "INELIGIBLE",
  REQUIRES_FALLBACK: "REQUIRES_FALLBACK",
  REQUIRES_MANUAL_REVIEW: "REQUIRES_MANUAL_REVIEW",
});

const ELIGIBILITY_STATUS = Object.freeze({
  ELIGIBLE: "ELIGIBLE",
  ELIGIBLE_WITH_FALLBACK: "ELIGIBLE_WITH_FALLBACK",
  INELIGIBLE: "INELIGIBLE",
});

const FALLBACK_ACTIONS = Object.freeze([
  "downgrade_media_type",
  "manual_review_required",
  "defer_generation",
  "retry_with_alternate_profile",
  "fail_fast",
]);

const QUALITY_REVIEW_SUPPORT = Object.freeze({
  NATIVE: "native",
  MANUAL_ONLY: "manual_only",
  NONE: "none",
});

const PROVIDER_MANAGER_CAPABILITY_IDS = Object.freeze([
  "image_generation",
  "animation",
  "video",
  "reference_character",
  "consistent_character",
  "transparent_layers",
  "audio",
  "lip_sync",
  "camera_motion",
  "scene_editing",
  "scene_continuity",
  "scene_generation",
  "upscaling",
  "accessibility_captions",
  "sensory_safe_output",
  "provenance_tracking",
  "quality_review",
  "productionIntegratedSceneV1",
  "integratedSceneGeneration",
  "referenceImageInput",
  "multipleReferenceImages",
  "identityConsistency",
  "characterConsistency",
  "actionControl",
  "continuityReference",
  "cinematicEducationalQuality",
  "characterReference",
  "strongCharacterConsistency",
  "subjectSpecificEdit",
  "maskedImageEdit",
  "regionEdit",
  "identityConditioning",
  "poseConditioning",
  "referenceStrengthControl",
  "compositionPreservation",
  "imageToVideo",
  "characterConsistentVideo",
  "firstFrameConditioning",
  "lastFrameConditioning",
  "motionControl",
]);

const FORBIDDEN_PROVIDER_TERMS = Object.freeze([
  "leonardo",
  "runway",
  "sora",
  "kling",
  "gpt",
  "api_key",
  "api_url",
  "provider_payload",
  "raw_prompt",
]);

module.exports = {
  PROVIDER_MANAGER_VERSION,
  PROVIDER_EXECUTION_PLAN_CONTRACT_NAME,
  PROVIDER_EXECUTION_PLAN_CONTRACT_VERSION,
  PROVIDER_MANAGER_PRODUCER,
  EXECUTION_STATUS,
  ELIGIBILITY_STATUS,
  FALLBACK_ACTIONS,
  QUALITY_REVIEW_SUPPORT,
  PROVIDER_MANAGER_CAPABILITY_IDS,
  FORBIDDEN_PROVIDER_TERMS,
};
