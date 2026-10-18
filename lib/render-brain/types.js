"use strict";

const RENDER_BRAIN_PRODUCER = "render_brain";
const RENDER_PLAN_CONTRACT_NAME = "RenderPlan";
const RENDER_PLAN_CONTRACT_VERSION = "1.0.0";
const RENDER_REQUEST_CONTRACT_NAME = "RenderRequest";
const RENDER_REQUEST_CONTRACT_VERSION = "1.0.0";
const QUALITY_REPORT_CONTRACT_NAME = "QualityReport";
const QUALITY_REPORT_CONTRACT_VERSION = "1.0.0";
const MEDIA_ASSET_RECORD_CONTRACT_NAME = "MediaAssetRecord";
const MEDIA_ASSET_RECORD_CONTRACT_VERSION = "1.0.0";

const MEDIA_TYPES = Object.freeze({
  STATIC_IMAGE: "STATIC_IMAGE",
  IMAGE_SEQUENCE: "IMAGE_SEQUENCE",
  SHORT_ANIMATION: "SHORT_ANIMATION",
  VIDEO: "VIDEO",
  MULTIMODAL: "MULTIMODAL",
});

const REQUEST_MEDIA_TYPES = Object.freeze({
  STATIC_IMAGE: "image",
  IMAGE_SEQUENCE: "image",
  SHORT_ANIMATION: "animation",
  VIDEO: "video",
  MULTIMODAL: "mixed",
});

const QUALITY_STATUS = Object.freeze({
  PASSED: "passed",
  FAILED: "failed",
  MANUAL_REVIEW: "manual_review",
});

const ASSET_STATUS = Object.freeze({
  PENDING: "pending",
  GENERATED: "generated",
  VALIDATED: "validated",
  FAILED: "failed",
  MANUAL_REVIEW: "manual_review",
});

const CAPABILITY_IDS = Object.freeze([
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
]);

const FORBIDDEN_RENDER_TERMS = Object.freeze([
  "openai",
  "leonardo",
  "runway",
  "sora",
  "kling",
  "gpt",
  "prompt",
  "provider_payload",
  "api_key",
  "api_url",
  "authorization",
  "bearer ",
]);

module.exports = {
  RENDER_BRAIN_PRODUCER,
  RENDER_PLAN_CONTRACT_NAME,
  RENDER_PLAN_CONTRACT_VERSION,
  RENDER_REQUEST_CONTRACT_NAME,
  RENDER_REQUEST_CONTRACT_VERSION,
  QUALITY_REPORT_CONTRACT_NAME,
  QUALITY_REPORT_CONTRACT_VERSION,
  MEDIA_ASSET_RECORD_CONTRACT_NAME,
  MEDIA_ASSET_RECORD_CONTRACT_VERSION,
  MEDIA_TYPES,
  REQUEST_MEDIA_TYPES,
  QUALITY_STATUS,
  ASSET_STATUS,
  CAPABILITY_IDS,
  FORBIDDEN_RENDER_TERMS,
};
