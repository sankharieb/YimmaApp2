"use strict";

const { REGRESSION_RISK_LEVELS } = require("./types");

function clamp(value, min = 0, max = 1) {
  return Math.max(min, Math.min(max, value));
}

function average(values) {
  if (values.length === 0) {
    return 0;
  }
  return values.reduce((sum, value) => sum + value, 0) / values.length;
}

function daysSince(timestamp, now = new Date()) {
  if (!timestamp) {
    return null;
  }
  const deltaMs = Math.max(0, now.getTime() - new Date(timestamp).getTime());
  return deltaMs / (1000 * 60 * 60 * 24);
}

function calculateRegressionRisk(input) {
  const progress = input.skillProgress || {};
  const observationSummaries = input.observationSummaries || [];
  const now = input.now ? new Date(input.now) : new Date();

  const relevantObservations = observationSummaries.filter((entry) => (entry.relatedSkillIds || []).includes(input.skillId));
  const recencyDays = daysSince(progress.lastObservedAt || progress.lastPracticedAt || null, now);
  const recencyPenalty =
    recencyDays == null ? 0.65 : recencyDays > 45 ? 1 : recencyDays > 21 ? 0.75 : recencyDays > 10 ? 0.45 : 0.15;

  const successDeclinePenalty =
    progress.status === "regression"
      ? 1
      : progress.status === "maintenance"
        ? 0.35
        : progress.status === "mastered" || progress.status === "generalized"
          ? 0.1
          : progress.status === "functional"
            ? 0.25
            : 0.45;
  const promptIncreasePenalty =
    progress.promptLevelTrend === "worsening"
      ? 1
      : progress.promptDependenceLevel === "high"
        ? 0.85
        : progress.promptDependenceLevel === "moderate"
          ? 0.55
          : progress.promptDependenceLevel === "minimal"
            ? 0.2
            : 0.1;
  const failedReviewPenalty = relevantObservations.some((entry) =>
    entry.summary.toLowerCase().includes("refusal") || entry.summary.toLowerCase().includes("no response")
  )
    ? 0.8
    : progress.status === "regression"
      ? 0.7
      : 0.15;
  const negativeObservationPenalty = clamp(
    average(
      relevantObservations.map((entry) => {
        const engagement = entry.signals?.engagement || "unknown";
        const regulation = entry.signals?.regulation || "unknown";
        const independence = entry.signals?.independence || "unknown";
        let penalty = 0;
        if (engagement === "negative") {
          penalty += 0.4;
        }
        if (regulation === "distressed") {
          penalty += 0.35;
        }
        if (independence === "worsening") {
          penalty += 0.25;
        }
        return penalty;
      })
    ),
    0,
    1
  );

  const riskScore = clamp(
    0.3 * recencyPenalty +
      0.25 * successDeclinePenalty +
      0.2 * promptIncreasePenalty +
      0.15 * failedReviewPenalty +
      0.1 * negativeObservationPenalty,
    0,
    1
  );

  let riskLevel = REGRESSION_RISK_LEVELS.UNKNOWN;
  if (relevantObservations.length === 0 && !progress.lastObservedAt) {
    riskLevel = REGRESSION_RISK_LEVELS.UNKNOWN;
  } else if (riskScore < 0.15) {
    riskLevel = REGRESSION_RISK_LEVELS.NONE;
  } else if (riskScore < 0.3) {
    riskLevel = REGRESSION_RISK_LEVELS.LOW;
  } else if (riskScore < 0.65) {
    riskLevel = REGRESSION_RISK_LEVELS.MODERATE;
  } else if (riskScore < 0.85) {
    riskLevel = REGRESSION_RISK_LEVELS.HIGH;
  } else {
    riskLevel = REGRESSION_RISK_LEVELS.CRITICAL;
  }

  const contributingFactors = [];
  const protectiveFactors = [];

  if (recencyDays != null) {
    if (recencyDays > 21) {
      contributingFactors.push(`Last evidence was ${Math.round(recencyDays)} day(s) ago`);
    } else {
      protectiveFactors.push("Recent evidence is still available");
    }
  }
  if (promptIncreasePenalty >= 0.55) {
    contributingFactors.push("Prompt dependence has increased or remains elevated");
  } else {
    protectiveFactors.push("Prompt dependence is low or stable");
  }
  if (negativeObservationPenalty >= 0.3) {
    contributingFactors.push("Recent observations indicate instability");
  }
  if (["mastered", "generalized", "maintenance"].includes(progress.status)) {
    protectiveFactors.push(`Current skill state is ${progress.status}`);
  }

  return {
    childId: input.childId,
    skillId: input.skillId,
    riskLevel,
    riskScore: Number(riskScore.toFixed(4)),
    contributingFactors,
    protectiveFactors,
    recommendedMitigation:
      riskLevel === REGRESSION_RISK_LEVELS.CRITICAL || riskLevel === REGRESSION_RISK_LEVELS.HIGH
        ? ["schedule an early review", "reduce new learning load", "increase support stability"]
        : riskLevel === REGRESSION_RISK_LEVELS.MODERATE
          ? ["keep the skill in review rotation", "monitor prompting and engagement"]
          : ["continue normal review schedule"],
    calculatedAt: new Date().toISOString(),
  };
}

module.exports = {
  calculateRegressionRisk,
};
