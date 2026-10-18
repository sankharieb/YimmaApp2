"use strict";

const LESSON_BLUEPRINT_PRODUCER = "lesson_brain";
const LESSON_BLUEPRINT_CONTRACT_NAME = "LessonBlueprint";
const LESSON_BLUEPRINT_CONTRACT_VERSION = "1.0.0";

const PREREQUISITE_OVERALL_STATUS = Object.freeze({
  CLEAR: "clear",
  PARTIAL: "partial",
  BLOCKED: "blocked",
});

const LEARNER_STATE_TARGETS = Object.freeze({
  INTRODUCED: "introduced",
  PRACTICING: "practicing",
  EMERGING: "emerging",
  MAINTENANCE: "maintenance",
  REVIEW: "review",
});

const REINFORCEMENT_TYPES = Object.freeze({
  SOCIAL: "social",
  VISUAL: "visual",
  TOKEN: "token",
  SENSORY: "sensory",
  ACTIVITY: "activity",
  PRAISE: "praise",
});

const REINFORCEMENT_TIMING = Object.freeze({
  AFTER_EACH_SUCCESS: "after_each_success",
  INTERMITTENT: "intermittent",
  COMPLETION_ONLY: "completion_only",
  ADAPTIVE: "adaptive",
});

const ADAPTATION_TRIGGERS = Object.freeze({
  NO_RESPONSE: "no_response",
  PARTIAL_SUCCESS: "partial_success",
  FRUSTRATION: "frustration",
  QUICK_SUCCESS: "quick_success",
  REPEATED_FAILURE: "repeated_failure",
  CAREGIVER_INTERRUPTION: "caregiver_interruption",
});

const ADAPTATION_RESPONSES = Object.freeze({
  SIMPLIFY: "simplify",
  REPEAT: "repeat",
  PAUSE: "pause",
  SHORTEN: "shorten",
  INCREASE_SUPPORT: "increase_support",
  FADE_SUPPORT: "fade_support",
  MOVE_TO_COMPLETION: "move_to_completion",
  STOP_AND_REVIEW: "stop_and_review",
});

const COGNITIVE_LOAD_LEVELS = Object.freeze({
  LOW: "low",
  MEDIUM: "medium",
  HIGH: "high",
});

const FORBIDDEN_LESSON_BLUEPRINT_TERMS = Object.freeze([
  "openai",
  "leonardo",
  "runway",
  "sora",
  "kling",
  "image_model",
  "render_provider",
]);

module.exports = {
  LESSON_BLUEPRINT_PRODUCER,
  LESSON_BLUEPRINT_CONTRACT_NAME,
  LESSON_BLUEPRINT_CONTRACT_VERSION,
  PREREQUISITE_OVERALL_STATUS,
  LEARNER_STATE_TARGETS,
  REINFORCEMENT_TYPES,
  REINFORCEMENT_TIMING,
  ADAPTATION_TRIGGERS,
  ADAPTATION_RESPONSES,
  COGNITIVE_LOAD_LEVELS,
  FORBIDDEN_LESSON_BLUEPRINT_TERMS,
};
