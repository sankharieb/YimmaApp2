"use strict";

const CHILD_ID_PATTERN = /^[a-z0-9_]+$/;

const OBSERVER_TYPES = Object.freeze({
  CAREGIVER: "caregiver",
  THERAPIST: "therapist",
  TEACHER: "teacher",
  YIMMA: "yimma",
  SYSTEM: "system",
});

const EVIDENCE_TYPES = Object.freeze({
  INDEPENDENT_SUCCESS: "independent_success",
  PROMPTED_SUCCESS: "prompted_success",
  PARTIAL_SUCCESS: "partial_success",
  REFUSAL: "refusal",
  NO_RESPONSE: "no_response",
  CAREGIVER_OBSERVATION: "caregiver_observation",
  THERAPIST_OBSERVATION: "therapist_observation",
  TEACHER_OBSERVATION: "teacher_observation",
  REGRESSION_SIGNAL: "regression_signal",
  ENGAGEMENT_SIGNAL: "engagement_signal",
});

const SKILL_STATUSES = Object.freeze({
  UNKNOWN: "unknown",
  INTRODUCED: "introduced",
  LEARNING: "learning",
  EMERGING: "emerging",
  FUNCTIONAL: "functional",
  MASTERED: "mastered",
  GENERALIZED: "generalized",
  MAINTENANCE: "maintenance",
  REGRESSION: "regression",
});

const PROMPT_DEPENDENCE_LEVELS = Object.freeze({
  NONE: "none",
  MINIMAL: "minimal",
  MODERATE: "moderate",
  HIGH: "high",
  UNKNOWN: "unknown",
});

const COMPLETION_STATUSES = Object.freeze({
  COMPLETED: "completed",
  PARTIAL: "partial",
  STOPPED: "stopped",
  REFUSED: "refused",
  UNKNOWN: "unknown",
});

const OBSERVATION_TYPES = Object.freeze({
  STRENGTH: "strength",
  CHALLENGE: "challenge",
  REGRESSION: "regression",
  SENSORY: "sensory",
  BEHAVIOR: "behavior",
  ENGAGEMENT: "engagement",
  COMMUNICATION: "communication",
  MOTOR: "motor",
  TRANSFER: "transfer",
  SESSION_OUTCOME: "session_outcome",
});

module.exports = {
  CHILD_ID_PATTERN,
  OBSERVER_TYPES,
  EVIDENCE_TYPES,
  SKILL_STATUSES,
  PROMPT_DEPENDENCE_LEVELS,
  COMPLETION_STATUSES,
  OBSERVATION_TYPES,
};
