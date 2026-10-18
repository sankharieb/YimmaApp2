"use strict";

const { READINESS_STATUSES } = require("./types");

function clamp(value, min = 0, max = 1) {
  return Math.max(min, Math.min(max, value));
}

function average(values) {
  if (values.length === 0) {
    return 0;
  }
  return values.reduce((sum, value) => sum + value, 0) / values.length;
}

function calculateReadiness(input) {
  const prerequisites = input.prerequisites || [];
  const currentSkillProgress = input.currentSkillProgress || null;
  const engagementProfile = input.engagementProfile || {};
  const regressionRisk = input.regressionRisk || null;
  const observationSummaries = input.observationSummaries || [];

  const prerequisiteMasteryScore = prerequisites.length === 0 ? 1 : average(prerequisites.map((entry) => entry.masteryScore || 0));
  const prerequisiteConfidenceScore = prerequisites.length === 0 ? 1 : average(prerequisites.map((entry) => entry.confidenceScore || 0));
  const transitionTolerance = String(engagementProfile.transitionTolerance || "unknown").toLowerCase();
  const engagementStabilityScore =
    transitionTolerance === "high"
      ? 0.9
      : transitionTolerance === "medium"
        ? 0.7
        : transitionTolerance === "low"
          ? 0.4
          : transitionTolerance === "variable"
            ? 0.5
            : 0.55;
  const supportEvidenceSignals = observationSummaries.filter((entry) =>
    (entry.relatedSkillIds || []).includes(input.skillId) &&
    ["caregiver", "therapist"].includes(entry.source)
  );
  const supportEvidenceScore = supportEvidenceSignals.length === 0
    ? (currentSkillProgress ? currentSkillProgress.confidenceScore || 0 : 0.4)
    : clamp(
        average(
          supportEvidenceSignals.map((entry) => {
            const prompting = entry.signals?.prompting || "unknown";
            if (prompting === "decreasing") {
              return 0.9;
            }
            if (prompting === "stable") {
              return 0.6;
            }
            if (prompting === "increasing") {
              return 0.3;
            }
            return 0.5;
          })
        ),
        0,
        1
      );
  const regressionPenalty = regressionRisk ? regressionRisk.riskScore || 0 : 0;

  const score = clamp(
    0.35 * prerequisiteMasteryScore +
      0.2 * prerequisiteConfidenceScore +
      0.2 * engagementStabilityScore +
      0.15 * supportEvidenceScore -
      0.1 * regressionPenalty,
    0,
    1
  );

  const blockers = [];
  const strengths = [];
  const unstablePrerequisites = [];

  for (const prerequisite of prerequisites) {
    if (["unknown", "regression"].includes(prerequisite.status)) {
      blockers.push(`Prerequisite ${prerequisite.skillId} is ${prerequisite.status}`);
    } else if ((prerequisite.confidenceScore || 0) < 0.5 || (prerequisite.masteryScore || 0) < 0.55) {
      unstablePrerequisites.push(prerequisite.skillId);
    } else {
      strengths.push(`Prerequisite ${prerequisite.skillId} is stable`);
    }
  }

  if (regressionRisk && ["high", "critical"].includes(regressionRisk.riskLevel)) {
    blockers.push(`Regression risk is ${regressionRisk.riskLevel}`);
  }
  if (
    supportEvidenceSignals.some(
      (entry) => entry.summary.toLowerCase().includes("distress") || entry.summary.toLowerCase().includes("avoid")
    )
  ) {
    blockers.push("Recent observations report distress or avoidance");
  }

  let status;
  if (blockers.length > 0) {
    status = READINESS_STATUSES.NOT_READY;
  } else if (score >= 0.75) {
    status = READINESS_STATUSES.READY;
  } else if (score >= 0.55 || unstablePrerequisites.length > 0) {
    status = READINESS_STATUSES.REVIEW_FIRST;
  } else if (score >= 0.4) {
    status = READINESS_STATUSES.NEEDS_SUPPORT;
  } else {
    status = READINESS_STATUSES.NOT_READY;
  }

  const rationale = [
    `Prerequisite mastery score ${prerequisiteMasteryScore.toFixed(2)}`,
    `Prerequisite confidence score ${prerequisiteConfidenceScore.toFixed(2)}`,
    `Engagement stability score ${engagementStabilityScore.toFixed(2)}`,
    `Support evidence score ${supportEvidenceScore.toFixed(2)}`,
    `Regression penalty ${regressionPenalty.toFixed(2)}`,
  ];

  return {
    childId: input.childId,
    skillId: input.skillId,
    status,
    score: Number(score.toFixed(4)),
    confidence: Number(average([prerequisiteConfidenceScore, supportEvidenceScore, engagementStabilityScore]).toFixed(4)),
    blockers,
    strengths,
    rationale,
    prerequisiteSummary: {
      total: prerequisites.length,
      satisfied: strengths.map((entry) => entry.replace("Prerequisite ", "").replace(" is stable", "")),
      missing: blockers
        .filter((entry) => entry.startsWith("Prerequisite "))
        .map((entry) => entry.replace("Prerequisite ", "").replace(/ is .+$/, "")),
      unstable: unstablePrerequisites,
    },
    calculatedAt: new Date().toISOString(),
  };
}

module.exports = {
  calculateReadiness,
};
