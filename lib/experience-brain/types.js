"use strict";

const EXPERIENCE_BRAIN_PRODUCER = "experience_brain";
const SESSION_OUTCOME_CONTRACT_NAME = "SessionOutcome";
const SESSION_OUTCOME_CONTRACT_VERSION = "1.0.0";

const SESSION_STATES = Object.freeze({
  IDLE: "Idle",
  PREPARING: "Preparing",
  GREETING: "Greeting",
  TEACHING: "Teaching",
  WAITING_FOR_LEARNER: "WaitingForLearner",
  ASSESSING: "Assessing",
  REINFORCING: "Reinforcing",
  TRANSITIONING: "Transitioning",
  PAUSED: "Paused",
  RECOVERING: "Recovering",
  COMPLETED: "Completed",
  ENDED: "Ended",
});

const RUNTIME_EVENT_TYPES = Object.freeze({
  LEARNER_RESPONSE: "learner_response",
  NO_RESPONSE: "no_response",
  CAREGIVER_PAUSE: "caregiver_pause",
  CAREGIVER_RESUME: "caregiver_resume",
  TIMEOUT: "timeout",
  INTERRUPTION: "interruption",
  SESSION_RESUME: "session_resume",
  LESSON_COMPLETE: "lesson_complete",
  PROVIDER_FAILURE: "provider_failure",
  MEDIA_COMPLETE: "media_complete",
  FRUSTRATION_SIGNAL: "frustration_signal",
  ENGAGEMENT_SIGNAL: "engagement_signal",
});

const RUNTIME_DECISION_TYPES = Object.freeze({
  WAIT: "wait",
  REPEAT: "repeat",
  SIMPLIFY: "simplify",
  CELEBRATE: "celebrate",
  TRANSITION: "transition",
  CAREGIVER_ASSIST: "caregiver_assist",
  PAUSE: "pause",
  RECOVER: "recover",
  COMPLETE: "complete",
  END_SESSION: "end_session",
});

const ENGAGEMENT_LEVELS = Object.freeze({
  VERY_LOW: "very_low",
  LOW: "low",
  MODERATE: "moderate",
  HIGH: "high",
  VERY_HIGH: "very_high",
});

const FRUSTRATION_LEVELS = Object.freeze({
  NONE: "none",
  LOW: "low",
  MODERATE: "moderate",
  HIGH: "high",
  CRITICAL: "critical",
});

const CAREGIVER_ACTIONS = Object.freeze({
  OBSERVE: "observe",
  WAIT: "wait",
  VERBAL_PROMPT: "verbal_prompt",
  PHYSICAL_SUPPORT: "physical_support",
  PRAISE: "praise",
  TERMINATE_SESSION: "terminate_session",
  RETRY_LATER: "retry_later",
});

const FORBIDDEN_EXPERIENCE_TERMS = Object.freeze([
  "openai",
  "leonardo",
  "runway",
  "sora",
  "kling",
  "image_model",
  "render_provider",
]);

module.exports = {
  EXPERIENCE_BRAIN_PRODUCER,
  SESSION_OUTCOME_CONTRACT_NAME,
  SESSION_OUTCOME_CONTRACT_VERSION,
  SESSION_STATES,
  RUNTIME_EVENT_TYPES,
  RUNTIME_DECISION_TYPES,
  ENGAGEMENT_LEVELS,
  FRUSTRATION_LEVELS,
  CAREGIVER_ACTIONS,
  FORBIDDEN_EXPERIENCE_TERMS,
};
