"use strict";

const { ADAPTIVE_DIFFICULTY, READINESS_STATUSES, REGRESSION_RISK_LEVELS } = require("./types");

function determineAdaptiveDifficulty(input) {
  const readiness = input.readinessAssessment;
  const regressionRisk = input.regressionRisk;
  const progress = input.skillProgress || {};
  const engagementLevel = String(input.engagementLevel || "unknown").toLowerCase();

  let recommendation = ADAPTIVE_DIFFICULTY.MAINTAIN;
  const reasons = [];
  const suggestedSupports = [];

  if (
    readiness.status === READINESS_STATUSES.NOT_READY ||
    [REGRESSION_RISK_LEVELS.HIGH, REGRESSION_RISK_LEVELS.CRITICAL].includes(regressionRisk.riskLevel) ||
    engagementLevel === "negative"
  ) {
    recommendation = ADAPTIVE_DIFFICULTY.PAUSE_NEW_LEARNING;
    reasons.push("Readiness or regression risk indicates stability work should come first");
    suggestedSupports.push("prioritize review", "reduce transitions", "increase modeling");
  } else if (
    readiness.status === READINESS_STATUSES.NEEDS_SUPPORT ||
    progress.promptDependenceLevel === "high" ||
    engagementLevel === "mixed"
  ) {
    recommendation = ADAPTIVE_DIFFICULTY.SIMPLIFY;
    reasons.push("The learner needs more support before increasing complexity");
    suggestedSupports.push("shorter steps", "more prompting", "extra repetition");
  } else if (
    readiness.status === READINESS_STATUSES.READY &&
    progress.status &&
    ["functional", "mastered", "generalized", "maintenance"].includes(progress.status) &&
    progress.promptDependenceLevel !== "moderate" &&
    progress.promptDependenceLevel !== "high"
  ) {
    recommendation = ADAPTIVE_DIFFICULTY.INCREASE;
    reasons.push("Readiness and current performance indicate capacity for a next step");
    suggestedSupports.push("introduce one new challenge", "keep supports available");
  } else {
    recommendation = ADAPTIVE_DIFFICULTY.MAINTAIN;
    reasons.push("Progress is present but should stabilize before changing difficulty");
    suggestedSupports.push("continue consistent practice");
  }

  return {
    childId: input.childId,
    skillId: input.skillId,
    recommendation,
    confidence: Number(((readiness.confidence + (1 - regressionRisk.riskScore)) / 2).toFixed(4)),
    reasons,
    suggestedSupports,
    calculatedAt: new Date().toISOString(),
  };
}

module.exports = {
  determineAdaptiveDifficulty,
};
