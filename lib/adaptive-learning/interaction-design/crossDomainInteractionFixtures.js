"use strict";

const { deepFreeze } = require("../contracts");
const { buildBasicAdditionConceptGraph, buildAlgebraConceptGraph, buildJobInterviewConceptGraph, buildRelationshipConceptGraph } = require("../concept-graph");
const { recommendLearningInteractionDesign } = require("./interactionRecommendation");

function build(graph, nodeId, pattern, options = {}) {
  const node = graph.nodes.find((item) => item.nodeId === nodeId);
  const state = deepFreeze({ nodeLearnerStateId: `${nodeId}_fixture_state`, nodeId, status: options.status || "DEVELOPING", evidenceIds: [], productionActive: false });
  const recommendation = deepFreeze({ recommendationId: `${nodeId}_fixture_recommendation`, targetNodeId: nodeId, requiresHumanReview: Boolean(options.requiresHumanReview), advisoryOnly: true });
  return recommendLearningInteractionDesign({ learnerId: `${graph.domain.toLowerCase()}_reference_learner`, learningGoalId: graph.learningGoalId, targetNode: node, nodeState: state, conceptRecommendation: recommendation, scaffoldingRecommendation: { currentLevel: "VERBAL_PROMPT", recommendedTrialLevel: "VERBAL_PROMPT", action: "HOLD", stateChangeCommitted: false }, accessibilityRequirements: ["PRESERVE_LEARNER_SPECIFIC_ACCESSIBILITY"], presentationConstraints: options.presentationConstraints || ["MATURITY_APPROPRIATE"], preferredPatterns: [pattern], caregiverParticipation: "NOT_REQUIRED", languageUncertainty: Boolean(options.languageUncertainty) });
}
function buildCrossDomainInteractionFixtures() {
  return deepFreeze({
    basicAddition: build(buildBasicAdditionConceptGraph(), "addition.combine_quantities", "SOLVE_PROBLEM"),
    algebra: build(buildAlgebraConceptGraph(), "algebra.solve_one_step_equation", "WORKED_EXAMPLE", { presentationConstraints: ["ADVANCED_ACADEMIC", "MATURITY_APPROPRIATE", "NO_CHILDLIKE_ASSUMPTIONS"] }),
    jobInterview: build(buildJobInterviewConceptGraph(), "interview.answer_question", "ROLE_PLAY", { presentationConstraints: ["ADULT_PROFESSIONAL", "MATURITY_APPROPRIATE"] }),
    relationship: build(buildRelationshipConceptGraph(), "relationship.personal_boundaries", "SCENARIO_RESPONSE", { presentationConstraints: ["MATURE", "AMBIGUITY_PRESERVED", "NO_BINARY_CORRECTNESS_WHEN_CONTEXT_UNCERTAIN"], requiresHumanReview: true, languageUncertainty: true }),
  });
}

module.exports = { buildCrossDomainInteractionFixtures };
