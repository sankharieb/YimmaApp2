"use strict";

const PERFORMANCE_BLUEPRINT_PRODUCER = "performance_blueprint_layer";
const PERFORMANCE_BLUEPRINT_CONTRACT_NAME = "PerformanceBlueprint";
const PERFORMANCE_BLUEPRINT_CONTRACT_VERSION = "1.0.0";

const CAREGIVER_ROLES = Object.freeze({
  OBSERVE: "observe",
  WAIT: "wait",
  VERBAL_PROMPT: "verbal_prompt",
  MODEL: "model",
  PHYSICAL_SUPPORT: "physical_support",
  REINFORCE: "reinforce",
});

const YIMMA_EMOTION_INTENTS = Object.freeze({
  WARM: "warm",
  FOCUSED: "focused",
  ENCOURAGING: "encouraging",
  CELEBRATORY: "celebratory",
  SUPPORTIVE: "supportive",
});

const WAIT_BEHAVIORS = Object.freeze({
  PAUSE_AND_OBSERVE: "pause_and_observe",
  WAIT_FOR_INITIATION: "wait_for_initiation",
  HOLD_SUPPORTIVE_PAUSE: "hold_supportive_pause",
  CELEBRATE_AND_RELEASE: "celebrate_and_release",
});

const FALLBACK_TRIGGERS = Object.freeze({
  NO_RESPONSE: "no_response",
  PARTIAL_SUCCESS: "partial_success",
  REFUSAL: "refusal",
  FRUSTRATION: "frustration",
  CAREGIVER_INTERRUPTION: "caregiver_interruption",
  QUICK_SUCCESS: "quick_success",
  REPEATED_FAILURE: "repeated_failure",
});

const FALLBACK_ACTIONS = Object.freeze({
  SIMPLIFY: "simplify",
  REPEAT: "repeat",
  ADD_PROMPT: "add_prompt",
  PAUSE: "pause",
  SKIP_TO_COMPLETION: "skip_to_completion",
  STOP_SESSION: "stop_session",
  FADE_SUPPORT: "fade_support",
  REVIEW_PREREQUISITE: "review_prerequisite",
});

const FORBIDDEN_PERFORMANCE_BLUEPRINT_TERMS = Object.freeze([
  "openai",
  "leonardo",
  "runway",
  "sora",
  "kling",
  "image_model",
  "render_provider",
]);

module.exports = {
  PERFORMANCE_BLUEPRINT_PRODUCER,
  PERFORMANCE_BLUEPRINT_CONTRACT_NAME,
  PERFORMANCE_BLUEPRINT_CONTRACT_VERSION,
  CAREGIVER_ROLES,
  YIMMA_EMOTION_INTENTS,
  WAIT_BEHAVIORS,
  FALLBACK_TRIGGERS,
  FALLBACK_ACTIONS,
  FORBIDDEN_PERFORMANCE_BLUEPRINT_TERMS,
};
