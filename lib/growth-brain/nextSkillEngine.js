"use strict";

function clamp(value, min = 0, max = 1) {
  return Math.max(min, Math.min(max, value));
}

function rankNextSkills(input) {
  const recommendations = [];
  const seen = new Set();
  const requestedSkill = input.requestedSkill || null;
  const targetDomain = input.targetDomain || null;
  const maxResults = input.maxResults || 5;

  function pushCandidate(candidate) {
    if (!candidate || seen.has(candidate.skillId)) {
      return;
    }
    seen.add(candidate.skillId);
    recommendations.push(candidate);
  }

  for (const readiness of input.readinessAssessments || []) {
    const progress = (input.skillProgressIndex || {})[readiness.skillId] || null;
    const regressionRisk = (input.regressionRiskIndex || {})[readiness.skillId] || { riskScore: 0, riskLevel: "unknown" };
    const caregiverGoalBoost = requestedSkill && readiness.skillId === requestedSkill && readiness.status !== "not_ready" ? 0.35 : 0;
    const recentMomentumScore =
      progress && ["emerging", "functional", "mastered", "generalized"].includes(progress.status)
        ? 0.75
        : progress && progress.status === "learning"
          ? 0.5
          : 0.25;
    const domainContinuityScore =
      targetDomain && progress && progress.domain === targetDomain
        ? 1
        : targetDomain && progress && progress.domain !== targetDomain
          ? 0.1
          : 0.6;
    const maintenanceUrgencyScore =
      progress && ["maintenance", "regression"].includes(progress.status)
        ? 0.8
        : regressionRisk.riskLevel === "moderate"
          ? 0.45
          : 0.1;
    const rankingScore = clamp(
      0.35 * readiness.score +
        0.2 * caregiverGoalBoost +
        0.15 * recentMomentumScore +
        0.15 * domainContinuityScore +
        0.1 * maintenanceUrgencyScore -
        0.15 * regressionRisk.riskScore,
      0,
      1
    );

    if (readiness.status === "not_ready" && !(requestedSkill && readiness.skillId === requestedSkill)) {
      continue;
    }

    pushCandidate({
      skillId: readiness.skillId,
      priority: rankingScore >= 0.75 ? "high" : rankingScore >= 0.5 ? "medium" : "low",
      readinessStatus: readiness.status,
      confidence: Number(readiness.confidence.toFixed(4)),
      rationale: readiness.rationale.join("; "),
      prerequisiteSummary: readiness.prerequisiteSummary,
      supportLevel:
        readiness.status === "needs_support"
          ? "high"
          : readiness.status === "review_first"
            ? "medium"
            : "low",
      rankingScore: Number(rankingScore.toFixed(4)),
    });
  }

  return recommendations
    .sort((left, right) => right.rankingScore - left.rankingScore)
    .slice(0, maxResults)
    .map(({ rankingScore, ...entry }) => entry);
}

module.exports = {
  rankNextSkills,
};
