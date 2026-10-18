"use strict";

const { evaluateQualityRules } = require("./qualityRules");
const { scoreQualityAssessment } = require("./qualityScoring");

function createQualityAssessment(providerExecutionResult, providerExecutionPlan) {
  const ruleResult = evaluateQualityRules(providerExecutionResult, providerExecutionPlan);
  const scores = scoreQualityAssessment(ruleResult);

  return {
    qualityStatus: ruleResult.qualityStatus,
    providerQualityTier: ruleResult.providerQualityTier,
    identityConfidence: scores.identityConfidence,
    educationalConfidence: scores.educationalConfidence,
    sceneCompleteness: scores.sceneCompleteness,
    providerConfidence: scores.providerConfidence,
    requiresHumanReview: ruleResult.requiresHumanReview,
    recommendedAction: ruleResult.recommendedAction,
    flags: ruleResult.flags,
  };
}

module.exports = {
  createQualityAssessment,
};

