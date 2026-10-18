"use strict";

const {
  GROWTH_PLAN_CONTRACT_NAME,
  GROWTH_PLAN_CONTRACT_VERSION,
  GROWTH_PLAN_PRODUCER,
} = require("./types");

function buildGrowthPlan(input) {
  const timestamp = new Date().toISOString();
  const strongRecommendations = input.nextRecommendedSkills
    .filter((entry) => entry.priority === "high")
    .map((entry) => entry.skillId);
  const uncertainRecommendations = input.nextRecommendedSkills
    .filter((entry) => entry.confidence < 0.55)
    .map((entry) => entry.skillId);
  const blockedAreas = input.readinessAssessments
    .filter((entry) => entry.status === "not_ready")
    .map((entry) => entry.skillId);

  const currentFocus = input.nextRecommendedSkills.slice(0, 3).map((entry) => ({
    skillId: entry.skillId,
    reason: entry.rationale,
    urgency: entry.priority,
    readinessStatus: entry.readinessStatus,
  }));

  return {
    contractName: GROWTH_PLAN_CONTRACT_NAME,
    contractVersion: GROWTH_PLAN_CONTRACT_VERSION,
    producedAt: timestamp,
    producer: GROWTH_PLAN_PRODUCER,
    growthPlanId: input.planId,
    planId: input.planId,
    childId: input.childId,
    graphVersion: input.graphVersion,
    generatedAt: timestamp,
    basedOnDevelopmentSnapshotId: input.snapshotId,
    currentFocus,
    nextRecommendedSkills: input.nextRecommendedSkills.map((entry) => ({
      skillId: entry.skillId,
      readinessStatus: entry.readinessStatus,
      confidence: entry.confidence,
      priority: entry.priority,
      rationale: entry.rationale,
      prerequisiteSummary: entry.prerequisiteSummary,
      supportLevel: entry.supportLevel,
    })),
    reviewSchedule: input.reviewSchedule,
    readinessAssessments: input.readinessAssessments,
    regressionRisks: input.regressionRisks,
    adaptiveDifficulty: input.adaptiveDifficulty,
    developmentForecast: {
      nearTermFocus: currentFocus.map((entry) => entry.skillId),
      blockedSkills: blockedAreas,
      trajectory: strongRecommendations.length > 0 ? "forward_progress" : "stabilize_and_review",
      uncertainty: uncertainRecommendations.length > 0 ? "moderate" : "low",
    },
    confidenceSummary: {
      planConfidence: Number(
        (
          input.readinessAssessments.reduce((sum, entry) => sum + entry.confidence, 0) /
          Math.max(1, input.readinessAssessments.length)
        ).toFixed(4)
      ),
      strongRecommendations,
      uncertainRecommendations,
      blockedAreas,
    },
    explanation: {
      summary:
        strongRecommendations.length > 0
          ? `Growth Brain identified ${strongRecommendations.length} strong next-step skill(s).`
          : "Growth Brain recommends stabilizing and reviewing current skills before advancing.",
      recommendationReasons: input.nextRecommendedSkills.map((entry) => `${entry.skillId}: ${entry.rationale}`),
      blockedPathways: input.readinessAssessments
        .filter((entry) => entry.blockers.length > 0)
        .map((entry) => `${entry.skillId}: ${entry.blockers.join("; ")}`),
      reviewReasons: input.reviewSchedule.items.map((entry) => `${entry.skillId}: ${entry.rationale}`),
      uncertaintyNotes: uncertainRecommendations.length > 0
        ? uncertainRecommendations.map((skillId) => `${skillId} has limited planning confidence`)
        : [],
    },
  };
}

module.exports = {
  buildGrowthPlan,
};
