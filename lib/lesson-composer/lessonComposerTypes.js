"use strict";

const LESSON_COMPOSER_CONTRACT_TYPE = "ProductionLessonPackage";
const LESSON_COMPOSER_CONTRACT_VERSION = "1.0.0";
const LESSON_COMPOSER_PRODUCER = "lesson_composer";
const LESSON_COMPOSER_SUPPORTED_SKILLS = Object.freeze(["brush_hair"]);
const LESSON_COMPOSER_BUILD_VERSION = "lesson_composer_v1";

const LESSON_STAGE_IDS = Object.freeze({
  WELCOME: "welcome_predictability",
  IDENTIFY_BRUSH: "identify_brush",
  STARTING_POSITION: "demonstrate_starting_position",
  MOTION: "demonstrate_brushing_motion",
  PRACTICE: "child_practice",
  REVIEW: "reinforcement_review",
});

const LESSON_TEACHING_METHOD = Object.freeze({
  VISUAL_MODELING_WITH_GUIDED_PRACTICE: "visual_modeling_with_guided_practice",
});

const LESSON_DIFFICULTY = Object.freeze({
  FOUNDATIONAL: "foundational",
  SUPPORTED_PRACTICE: "supported_practice",
  BUILDING_INDEPENDENCE: "building_independence",
});

const IDENTITY_LOCK_RULE = Object.freeze({
  required: true,
  lockLevel: "canonical_character_required",
});

const FORBIDDEN_PROVIDER_TERMS = Object.freeze(["openai", "leonardo", "runway", "sora", "kling", "gpt"]);
const FORBIDDEN_VISUAL_TERMS = Object.freeze(["poster", "flashcard", "card layout", "object card", "sticker icon"]);
const FORBIDDEN_RAW_FIELDS = Object.freeze(["prompt", "visualPrompt", "providerPayload", "adapterPayload"]);

module.exports = {
  LESSON_COMPOSER_CONTRACT_TYPE,
  LESSON_COMPOSER_CONTRACT_VERSION,
  LESSON_COMPOSER_PRODUCER,
  LESSON_COMPOSER_SUPPORTED_SKILLS,
  LESSON_COMPOSER_BUILD_VERSION,
  LESSON_STAGE_IDS,
  LESSON_TEACHING_METHOD,
  LESSON_DIFFICULTY,
  IDENTITY_LOCK_RULE,
  FORBIDDEN_PROVIDER_TERMS,
  FORBIDDEN_VISUAL_TERMS,
  FORBIDDEN_RAW_FIELDS,
};
