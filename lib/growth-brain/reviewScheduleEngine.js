"use strict";

const { REVIEW_TYPES, REGRESSION_RISK_LEVELS } = require("./types");

function createReviewSchedule(input) {
  const items = (input.skillProgressList || []).map((progress) => {
    let reviewType = REVIEW_TYPES.EMERGING;
    let suggestedReviewWithinDays = 3;
    let urgency = "medium";

    if (progress.status === "introduced" || progress.status === "unknown") {
      reviewType = REVIEW_TYPES.NEWLY_INTRODUCED;
      suggestedReviewWithinDays = 1;
      urgency = "high";
    } else if (progress.status === "learning" || progress.status === "emerging" || progress.status === "functional") {
      reviewType = REVIEW_TYPES.EMERGING;
      suggestedReviewWithinDays = progress.status === "functional" ? 4 : 2;
      urgency = progress.status === "functional" ? "medium" : "high";
    } else if (progress.status === "mastered") {
      reviewType = REVIEW_TYPES.MASTERED;
      suggestedReviewWithinDays = 10;
      urgency = "medium";
    } else if (progress.status === "generalized" || progress.status === "maintenance") {
      reviewType = REVIEW_TYPES.GENERALIZED;
      suggestedReviewWithinDays = progress.status === "maintenance" ? 21 : 28;
      urgency = "low";
    } else if (progress.status === "regression") {
      reviewType = REVIEW_TYPES.REGRESSION_RISK;
      suggestedReviewWithinDays = 1;
      urgency = "high";
    }

    const regressionRisk = (input.regressionRisks || []).find((entry) => entry.skillId === progress.skillId);
    if (regressionRisk) {
      if ([REGRESSION_RISK_LEVELS.HIGH, REGRESSION_RISK_LEVELS.CRITICAL].includes(regressionRisk.riskLevel)) {
        suggestedReviewWithinDays = Math.min(suggestedReviewWithinDays, 1);
        urgency = "high";
        reviewType = REVIEW_TYPES.REGRESSION_RISK;
      } else if (regressionRisk.riskLevel === REGRESSION_RISK_LEVELS.MODERATE) {
        suggestedReviewWithinDays = Math.min(suggestedReviewWithinDays, 3);
      }
    }

    return {
      skillId: progress.skillId,
      reviewType,
      suggestedReviewWithinDays,
      frequencyDays: suggestedReviewWithinDays,
      urgency,
      rationale: `Skill status ${progress.status} with ${regressionRisk ? regressionRisk.riskLevel : "unknown"} regression risk`,
    };
  });

  return {
    generatedAt: new Date().toISOString(),
    items: items.sort((left, right) => left.suggestedReviewWithinDays - right.suggestedReviewWithinDays),
  };
}

module.exports = {
  createReviewSchedule,
};
