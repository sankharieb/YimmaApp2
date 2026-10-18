"use strict";

const { createCaregiverEvidenceRequest } = require("./caregiverInsightContracts");
const { CAREGIVER_RESPONSE_TYPES } = require("./caregiverInsightConstants");

function buildCaregiverEvidenceRequest({ learnerId, learningGoalId, targetNode, nodeState, generalizationDimension = null, environment = null }) {
  return createCaregiverEvidenceRequest({ learnerId, learningGoalId, targetNodeId: targetNode?.nodeId || null, observationQuestion: targetNode ? `When they tried ${targetNode.title.toLowerCase()}, what level of help was needed?` : "What happened when the learner tried this skill?", allowedResponseTypes: CAREGIVER_RESPONSE_TYPES, promptLevelRequested: "STRUCTURED_SUPPORT_LEVEL", environmentRequested: environment, generalizationDimensionRequested: generalizationDimension, whyThisEvidenceMatters: targetNode ? `This helps YIMMA understand progress with ${targetNode.title.toLowerCase()} without assuming success from lesson completion.` : "This helps YIMMA distinguish observed performance from exposure.", sourceEvidenceIds: nodeState?.evidenceIds || [], requiresHumanReview: false });
}

module.exports = { buildCaregiverEvidenceRequest };
