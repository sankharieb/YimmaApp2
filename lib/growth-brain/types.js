"use strict";

const READINESS_STATUSES = Object.freeze({
  READY: "ready",
  NOT_READY: "not_ready",
  REVIEW_FIRST: "review_first",
  NEEDS_SUPPORT: "needs_support",
});

const REGRESSION_RISK_LEVELS = Object.freeze({
  NONE: "none",
  LOW: "low",
  MODERATE: "moderate",
  HIGH: "high",
  CRITICAL: "critical",
  UNKNOWN: "unknown",
});

const ADAPTIVE_DIFFICULTY = Object.freeze({
  SIMPLIFY: "simplify",
  MAINTAIN: "maintain",
  INCREASE: "increase",
  PAUSE_NEW_LEARNING: "pause_new_learning",
});

const REVIEW_TYPES = Object.freeze({
  NEWLY_INTRODUCED: "newly_introduced",
  EMERGING: "emerging",
  MASTERED: "mastered",
  GENERALIZED: "generalized",
  REGRESSION_RISK: "regression_risk",
});

const GROWTH_PLAN_PRODUCER = "growth_brain";
const GROWTH_PLAN_CONTRACT_NAME = "GrowthPlan";
const GROWTH_PLAN_CONTRACT_VERSION = "1.0.0";

const FORBIDDEN_GROWTH_PLAN_TERMS = Object.freeze([
  "openai",
  "leonardo",
  "runway",
  "sora",
  "kling",
  "image_model",
  "render_provider",
]);

module.exports = {
  READINESS_STATUSES,
  REGRESSION_RISK_LEVELS,
  ADAPTIVE_DIFFICULTY,
  REVIEW_TYPES,
  GROWTH_PLAN_PRODUCER,
  GROWTH_PLAN_CONTRACT_NAME,
  GROWTH_PLAN_CONTRACT_VERSION,
  FORBIDDEN_GROWTH_PLAN_TERMS,
};
