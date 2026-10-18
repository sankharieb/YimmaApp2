"use strict";

const { createCaregiverLearningInsight } = require("./caregiverInsightContracts");
const { buildCaregiverEvidenceRequest } = require("./caregiverEvidenceRequest");

function phraseList(values) { if (!values.length) return "No new skill performance has been confirmed yet."; if (values.length === 1) return values[0]; return `${values.slice(0, -1).join(", ")} and ${values.at(-1)}`; }
function synthesizeCaregiverLearningInsight({ graph, learnerId, nodeStates, parentGoalSummary, recommendation }) {
  const byId = new Map(graph.nodes.map((node) => [node.nodeId, node]));
  const stateById = new Map(nodeStates.map((state) => [state.nodeId, state]));
  const established = parentGoalSummary.establishedNodeIds.map((id) => byId.get(id)?.title).filter(Boolean);
  const targetNode = byId.get(recommendation.targetNodeId) || null;
  const targetState = targetNode ? stateById.get(targetNode.nodeId) : null;
  const evidenceRequest = buildCaregiverEvidenceRequest({ learnerId, learningGoalId: graph.learningGoalId, targetNode, nodeState: targetState });
  const positiveProgress = established.length ? established.map((title) => `${title} is supported by observed evidence.`) : [];
  const support = targetNode ? [`Support is still helpful for ${targetNode.title.toLowerCase()}.`] : ["No unresolved eligible concept target was selected."];
  const action = targetNode?.nodeId.endsWith("reduced_support_performance") ? "Give a few seconds to begin before offering a small reminder." : targetNode?.nodeType === "LOCATION" ? "Ask them to show you where the item is used." : targetNode ? `Offer one clear opportunity to ${targetNode.title.toLowerCase()}, then note what help was needed.` : "Observe the skill in a familiar routine and report what happened.";
  return createCaregiverLearningInsight({ learnerId, learningGoalId: graph.learningGoalId, summaryTitle: "What YIMMA noticed", summaryBody: established.length ? `Observed evidence supports: ${phraseList(established.map((x) => x.toLowerCase()))}.` : "YIMMA needs more direct evidence before describing skill performance.", whatLearnerUnderstands: established.filter((title) => /recognize|understand|identify/i.test(title)), whatLearnerCanDo: established.filter((title) => !/recognize|understand|identify/i.test(title)), whereSupportIsNeeded: support, whatYimmaWillWorkOnNext: targetNode ? `Work on ${targetNode.title.toLowerCase()}.` : recommendation.recommendationType === "GENERALIZATION_PRACTICE" ? "Practice the established skill in one carefully changed context." : "Collect clearer evidence before selecting a new target.", caregiverActionSuggestion: action, evidenceYimmaWouldLikeNext: evidenceRequest, positiveProgress, uncertainties: [...(recommendation.uncertainties || [])], sourceNodeIds: nodeStates.map((x) => x.nodeId), sourceEvidenceIds: [...new Set(nodeStates.flatMap((x) => x.evidenceIds))], sourceRecommendationIds: [recommendation.recommendationId], requiresHumanReview: recommendation.requiresHumanReview, diagnosticConclusionMade: false, lessonCompletionTreatedAsSuccess: false });
}

module.exports = { synthesizeCaregiverLearningInsight };
