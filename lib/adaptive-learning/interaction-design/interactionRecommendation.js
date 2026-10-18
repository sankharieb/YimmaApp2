"use strict";

const { createLearningInteractionIntent } = require("./learningInteractionContracts");
const { assertValidLearningInteractionIntent } = require("./interactionIntentValidator");
const { PATTERN_FAMILIES } = require("./interactionDesignConstants");

const BOUNDARIES = Object.freeze({
  "brush_hair.recognize_hairbrush": { objective: "Recognize and discriminate a hairbrush in the current representation.", action: "Select the hairbrush from meaningful distractors.", created: ["HAIRBRUSH_RECOGNITION_IN_CURRENT_REPRESENTATION"], notCreated: ["PURPOSE_UNDERSTANDING", "BODY_TARGET_UNDERSTANDING", "MOTOR_PERFORMANCE", "SEQUENCE_COMPLETION", "INDEPENDENCE", "GENERALIZATION", "RETENTION", "MASTERY_FROM_ONE_RESPONSE"] },
  "brush_hair.understand_hairbrush_purpose": { objective: "Connect a hairbrush with its purpose of brushing hair.", action: "Match or identify the object used for hair.", created: ["HAIRBRUSH_PURPOSE_ASSOCIATION_IN_CURRENT_CONTEXT"], notCreated: ["PHYSICAL_USE", "MOTOR_ABILITY", "SEQUENCE_COMPLETION", "INDEPENDENCE", "GENERALIZATION"] },
  "brush_hair.identify_hair_target": { objective: "Identify hair as the target location for a hairbrush.", action: "Identify, select, or point to the hair area using an accessible response modality.", created: ["HAIR_TARGET_LOCATION_UNDERSTANDING"], notCreated: ["PHYSICAL_POSITIONING", "BRUSHING_ACTION", "SEQUENCE_COMPLETION", "INDEPENDENCE"] },
  "brush_hair.position_brush_on_hair": { objective: "Position a hairbrush appropriately on hair.", action: "After an optional model, attempt to position the brush on hair.", created: ["OBSERVED_POSITIONING_PERFORMANCE_AT_RECORDED_SUPPORT_LEVEL"], notCreated: ["FULL_BRUSHING_ACTION", "SEQUENCE_COMPLETION", "INDEPENDENCE", "GENERALIZATION"] },
  "brush_hair.perform_brushing_action": { objective: "Perform an appropriate brushing movement while contacting hair.", action: "Attempt the modeled brushing action with the recorded level of instructional support.", created: ["OBSERVED_BRUSHING_ACTION_AT_RECORDED_SUPPORT_LEVEL"], notCreated: ["FULL_SEQUENCE_COMPLETION", "INDEPENDENCE_FROM_ONE_ATTEMPT", "GENERALIZATION", "RETENTION"] },
  "brush_hair.complete_brushing_sequence": { objective: "Complete or demonstrate knowledge of the brushing sequence.", action: "Complete the real-world sequence or order its steps, with the evidence class kept explicit.", created: ["SEQUENCE_KNOWLEDGE_OR_PERFORMANCE_AS_EXPLICITLY_OBSERVED"], notCreated: ["REAL_WORLD_PERFORMANCE_FROM_SCREEN_ORDERING", "INDEPENDENCE_FROM_ONE_ATTEMPT", "GENERALIZATION", "RETENTION"] },
});

function choosePattern(node, nodeState, preferredPatterns = []) {
  const family = PATTERN_FAMILIES[node.nodeType] || ["ANSWER_PROMPT"];
  const allowed = preferredPatterns.filter((item) => family.includes(item));
  if (allowed.length) return allowed[0];
  if (["ACTION", "SEQUENCE"].includes(node.nodeType) && ["UNASSESSED", "BLOCKED"].includes(nodeState.status)) return "OBSERVE_MODEL";
  if (node.nodeType === "ACTION" && nodeState.status === "DEVELOPING") return "IMITATE";
  if (node.nodeType === "SEQUENCE" && nodeState.status === "DEVELOPING") return "COMPLETE_SEQUENCE";
  return family[0];
}
function purposeFor(pattern, nodeState, options) {
  if (options.generalizationDimension) return "GENERALIZATION_PROBE";
  if (options.retentionCheck) return "RETRIEVAL_CHECK";
  if (pattern === "OBSERVE_MODEL") return "MODEL_SKILL";
  if (pattern === "SELECT_FROM_CHOICES") return "DISCRIMINATION_CHECK";
  if (["IMITATE", "COMPLETE_SEQUENCE", "PERFORM_ACTION", "REAL_WORLD_TRIAL"].includes(pattern)) return nodeState.status === "ESTABLISHED" ? "INDEPENDENT_TRIAL" : "GUIDED_PRACTICE";
  return "CHECK_UNDERSTANDING";
}
function recommendLearningInteractionDesign({ learnerId, learningGoalId, targetNode, nodeState, conceptRecommendation, scaffoldingRecommendation, teachingStrategyRecommendation = null, accessibilityRequirements = [], presentationConstraints = [], availableModalities = ["SELECTION", "GESTURE", "AAC", "SPEECH", "TYPING", "PHYSICAL_PERFORMANCE", "CAREGIVER_OBSERVED_ACTION"], preferredPatterns = [], generalizationDimension = null, generalizationVariation = null, retentionCheck = false, caregiverParticipation = "NOT_REQUIRED", processingTime = "ALLOW_MEANINGFUL_WAIT", languageUncertainty = false }) {
  const boundary = BOUNDARIES[targetNode.nodeId] || { objective: targetNode.description, action: targetNode.observableBehavior, created: [`DIRECT_EVIDENCE_FOR_${targetNode.nodeId}`], notCreated: ["MASTERY_FROM_ONE_RESPONSE", "UNREQUESTED_GENERALIZATION", "UNOBSERVED_REAL_WORLD_PERFORMANCE"] };
  const pattern = choosePattern(targetNode, nodeState, preferredPatterns);
  const exposureOnly = pattern === "OBSERVE_MODEL";
  const intent = createLearningInteractionIntent({ learnerId, learningGoalId, targetNodeId: targetNode.nodeId, interactionPurpose: purposeFor(pattern, nodeState, { generalizationDimension, retentionCheck }), instructionalFunctions: exposureOnly ? ["MODEL"] : ["PRACTICE", "CHECK"], teachingObjective: boundary.objective, learnerAction: { description: exposureOnly ? "Observe the model; no learner performance is claimed." : boundary.action, responseOpportunity: !exposureOnly, processingTime, possibleOutcomes: ["OBSERVED_SUCCESS", "OBSERVED_DIFFICULTY", "NO_RESPONSE", "INCORRECT_RESPONSE", "DID_NOT_ATTEMPT", "UNABLE_TO_COMPLETE", "CAREGIVER_ENDED_ATTEMPT", "UNCERTAIN_WORDING_COMPREHENSION"], alternativeResponseModalitiesAllowed: true }, expectedObservableBehavior: exposureOnly ? "Learner is offered exposure to a model; observation is not scored as performance." : targetNode.observableBehavior, interactionPattern: pattern, appropriatePatternFamily: PATTERN_FAMILIES[targetNode.nodeType] || [], currentScaffoldingLevel: scaffoldingRecommendation.currentLevel, trialScaffoldingLevel: scaffoldingRecommendation.recommendedTrialLevel, scaffoldingAction: scaffoldingRecommendation.action, allowedModalities: availableModalities, accessibilityRequirements, presentationConstraints, evidenceCreated: exposureOnly ? ["NON_PERFORMANCE_EXPOSURE"] : boundary.created, evidenceNotCreated: exposureOnly ? [...boundary.notCreated, "LEARNER_PERFORMANCE"] : boundary.notCreated, successEvidenceRequirements: exposureOnly ? ["NONE_EXPOSURE_ONLY"] : ["OBSERVED_LEARNER_ACTION", "RECORDED_RESPONSE_OUTCOME", "RECORDED_SUPPORT_LEVEL"], difficultyEvidenceRequirements: ["OBSERVED_RESPONSE_OUTCOME", "DO_NOT_DIAGNOSE", languageUncertainty ? "PRESERVE_WORDING_UNCERTAINTY" : "PRESERVE_UNCERTAINTY"], generalizationDimension, generalizationVariation, reinforcementEligibility: exposureOnly ? "EPISODE_CLOSURE_ONLY" : "PERFORMANCE_REINFORCEMENT_IF_SUCCESS_EVIDENCE", caregiverParticipation, requiresHumanReview: Boolean(conceptRecommendation.requiresHumanReview), reviewReasons: conceptRecommendation.requiresHumanReview ? ["SOURCE_CONCEPT_RECOMMENDATION_REQUIRES_REVIEW"] : [], sourceConceptRecommendationId: conceptRecommendation.recommendationId, sourceNodeStateIds: [nodeState.nodeLearnerStateId], sourceEvidenceIds: nodeState.evidenceIds, returnabilityDescriptors: ["FAMILIARITY", "AGENCY", "APPROPRIATE_CHALLENGE", "VISIBLE_PROGRESS"], caregiverInsightPotential: `Clarify current evidence for ${targetNode.title.toLowerCase()}.`, caregiverEvidencePotential: caregiverParticipation === "NOT_REQUIRED" ? "Request caregiver observation only if the learner interaction cannot provide the needed real-world evidence." : "Structured caregiver observation may provide otherwise unavailable real-world evidence.", semanticOnly: true });
  return assertValidLearningInteractionIntent(intent);
}

module.exports = { BOUNDARIES, recommendLearningInteractionDesign };
