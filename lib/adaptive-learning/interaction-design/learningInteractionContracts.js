"use strict";

const { deterministicId } = require("../canonicalSerialization");
const { deepFreeze } = require("../contracts");

function createLearningInteractionIntent(input) {
  const body = { contractName: "LearningInteractionIntent", contractVersion: "1.0.0", productionActive: false, productionInfluence: false, productionMutation: false, persistencePerformed: false, providerCallPerformed: false, lessonExecutionPerformed: false, stateChangeCommitted: false, ...JSON.parse(JSON.stringify(input)) };
  body.interactionId ||= deterministicId("learning_interaction", body);
  return deepFreeze(body);
}
function createLearningInteractionDesignReview(input) {
  const body = { contractName: "LearningInteractionDesignReview", contractVersion: "1.0.0", status: "INACTIVE_HUMAN_REVIEW_ARTIFACT", humanReview: { state: "NOT_REVIEWED", reviewer: null, reviewedAt: null, notes: null }, productionActive: false, productionInfluence: false, productionMutation: false, persistencePerformed: false, providerCallPerformed: false, lessonExecutionPerformed: false, ...JSON.parse(JSON.stringify(input)) };
  body.reviewId ||= deterministicId("interaction_design_review", body);
  return deepFreeze(body);
}

module.exports = { createLearningInteractionIntent, createLearningInteractionDesignReview };
