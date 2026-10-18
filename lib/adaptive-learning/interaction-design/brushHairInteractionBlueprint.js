"use strict";

const { deepFreeze } = require("../contracts");
const { buildBrushHairConceptGraph } = require("../concept-graph");
const { recommendLearningInteractionDesign } = require("./interactionRecommendation");

const PATTERN_BY_NODE = Object.freeze({
  "brush_hair.recognize_hairbrush": "SELECT_FROM_CHOICES",
  "brush_hair.understand_hairbrush_purpose": "MATCH",
  "brush_hair.identify_hair_target": "POINT_OR_IDENTIFY",
  "brush_hair.position_brush_on_hair": "IMITATE",
  "brush_hair.perform_brushing_action": "PERFORM_ACTION",
  "brush_hair.complete_brushing_sequence": "ORDER_SEQUENCE",
});
function syntheticState(node, index) { return deepFreeze({ nodeLearnerStateId: `interaction_design_state_${index + 1}`, nodeId: node.nodeId, status: ["ACTION", "SEQUENCE"].includes(node.nodeType) ? "DEVELOPING" : "UNASSESSED", evidenceIds: [], productionActive: false, persistencePerformed: false }); }
function recommendation(node, index) { return deepFreeze({ recommendationId: `interaction_design_recommendation_${index + 1}`, targetNodeId: node.nodeId, requiresHumanReview: false, advisoryOnly: true, productionActive: false }); }
function scaffold(node) { const action = ["ACTION", "SEQUENCE"].includes(node.nodeType) ? "HOLD" : "HOLD"; return deepFreeze({ currentLevel: ["ACTION", "SEQUENCE"].includes(node.nodeType) ? "GUIDED_MODEL" : "VERBAL_PROMPT", recommendedTrialLevel: ["ACTION", "SEQUENCE"].includes(node.nodeType) ? "GUIDED_MODEL" : "VERBAL_PROMPT", action, stateChangeCommitted: false }); }
function buildBrushHairInteractionBlueprint() {
  const graph = buildBrushHairConceptGraph();
  const contentNodes = graph.nodes.filter((node) => node.nodeId !== "brush_hair.reduced_support_performance");
  const interactions = contentNodes.map((node, index) => recommendLearningInteractionDesign({ learnerId: "brush_hair_interaction_reference_learner", learningGoalId: graph.learningGoalId, targetNode: node, nodeState: syntheticState(node, index), conceptRecommendation: recommendation(node, index), scaffoldingRecommendation: scaffold(node), accessibilityRequirements: ["PRESERVE_LEARNER_SPECIFIC_ACCESSIBILITY", "ALLOW_ADDITIONAL_PROCESSING_TIME", "ALLOW_ALTERNATIVE_RESPONSE_MODALITY"], presentationConstraints: ["MATURITY_APPROPRIATE", "PREDICTABLE", "REDUCED_SENSORY_LOAD_WHEN_REQUESTED"], preferredPatterns: [PATTERN_BY_NODE[node.nodeId]], caregiverParticipation: ["brush_hair.position_brush_on_hair", "brush_hair.perform_brushing_action", "brush_hair.complete_brushing_sequence"].includes(node.nodeId) ? "OPTIONAL_WHEN_REAL_WORLD_EVIDENCE_IS_UNAVAILABLE" : "NOT_REQUIRED" }));
  return deepFreeze({ blueprintId: "brush_hair_gold_standard_interaction_blueprint_v1", status: "EVALUATION_ONLY", learningGoalId: graph.learningGoalId, graphId: graph.graphId, interactionCount: interactions.length, interactions, reducedSupportNodeAudit: { nodeId: "brush_hair.reduced_support_performance", currentPhase219NStatus: "PRESERVED_FOR_HISTORY", finding: "Support requirement describes how much help is needed, not what content is learned.", recommendation: "REMOVE_FROM_FUTURE_AUTHORITATIVE_CONTENT_GRAPH_AND_REPRESENT_THROUGH_EXISTING_SCAFFOLDING_STATE", implemented: false }, independenceRepresentation: "EXISTING_MASTERY_AND_EXPLICIT_EVIDENCE_DIMENSION_NOT_CONCEPT_NODE", generalizationRepresentation: "EXISTING_TYPED_GENERALIZATION_DIMENSION_NOT_CONCEPT_NODE", retentionRepresentation: "EXISTING_TIME_SEPARATED_STATE_DIMENSION_NOT_CONCEPT_NODE", productionActive: false, productionInfluence: false, productionMutation: false });
}

module.exports = { PATTERN_BY_NODE, buildBrushHairInteractionBlueprint };
