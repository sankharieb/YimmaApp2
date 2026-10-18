"use strict";

const { INTERACTION_PURPOSES, INTERACTION_PATTERNS, RESPONSE_OUTCOMES, RETURNABILITY_DESCRIPTORS, REINFORCEMENT_ELIGIBILITY } = require("./interactionDesignConstants");

function validateLearningInteractionIntent(value) {
  const errors = [];
  const add = (code, path, message) => errors.push({ code, path, message });
  if (!value || value.contractName !== "LearningInteractionIntent") add("INVALID_CONTRACT", "$", "LearningInteractionIntent required");
  ["interactionId", "learnerId", "learningGoalId", "targetNodeId", "teachingObjective", "expectedObservableBehavior", "currentScaffoldingLevel", "trialScaffoldingLevel", "scaffoldingAction", "sourceConceptRecommendationId"].forEach((key) => { if (!value?.[key]) add("REQUIRED_FIELD", `$.${key}`, `${key} required`); });
  if (!INTERACTION_PURPOSES.includes(value?.interactionPurpose)) add("INVALID_PURPOSE", "$.interactionPurpose", "unsupported interaction purpose");
  if (!INTERACTION_PATTERNS.includes(value?.interactionPattern)) add("INVALID_PATTERN", "$.interactionPattern", "unsupported interaction pattern");
  if (!REINFORCEMENT_ELIGIBILITY.includes(value?.reinforcementEligibility)) add("INVALID_REINFORCEMENT", "$.reinforcementEligibility", "unsupported reinforcement eligibility");
  ["instructionalFunctions", "allowedModalities", "accessibilityRequirements", "presentationConstraints", "evidenceCreated", "evidenceNotCreated", "successEvidenceRequirements", "difficultyEvidenceRequirements", "sourceNodeStateIds", "sourceEvidenceIds", "reviewReasons", "returnabilityDescriptors"].forEach((key) => { if (!Array.isArray(value?.[key]) || (["evidenceCreated", "evidenceNotCreated", "successEvidenceRequirements", "difficultyEvidenceRequirements"].includes(key) && value[key].length === 0)) add("REQUIRED_FIELD", `$.${key}`, `${key} must be an array`); });
  if (!value?.learnerAction || typeof value.learnerAction !== "object" || !value.learnerAction.description) add("REQUIRED_FIELD", "$.learnerAction", "learner action required");
  if (Array.isArray(value?.learnerAction?.possibleOutcomes)) value.learnerAction.possibleOutcomes.forEach((outcome) => { if (!RESPONSE_OUTCOMES.includes(outcome)) add("INVALID_RESPONSE_OUTCOME", "$.learnerAction.possibleOutcomes", outcome); });
  if (Array.isArray(value?.returnabilityDescriptors)) value.returnabilityDescriptors.forEach((item) => { if (!RETURNABILITY_DESCRIPTORS.includes(item)) add("INVALID_RETURNABILITY", "$.returnabilityDescriptors", item); });
  ["productionActive", "productionInfluence", "productionMutation", "persistencePerformed", "providerCallPerformed", "lessonExecutionPerformed", "stateChangeCommitted"].forEach((key) => { if (value?.[key] !== false) add("ISOLATION_VIOLATION", `$.${key}`, `${key} must be false`); });
  if (/providerPrompt|apiKey|modelId|screenLayout|buttonStyle|cameraImplementation/i.test(JSON.stringify(value || {}))) add("IMPLEMENTATION_CONTAMINATION", "$", "provider/UI implementation fields forbidden");
  return { valid: errors.length === 0, errors, value };
}
function assertValidLearningInteractionIntent(value) { const result = validateLearningInteractionIntent(value); if (!result.valid) { const error = new Error(`LEARNING_INTERACTION_VALIDATION_FAILED:${result.errors.map((x) => x.code).join(",")}`); error.code = "LEARNING_INTERACTION_VALIDATION_FAILED"; error.errors = result.errors; throw error; } return value; }

module.exports = { validateLearningInteractionIntent, assertValidLearningInteractionIntent };
