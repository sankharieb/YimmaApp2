"use strict";

const { createLearningInteractionDesignReview } = require("./learningInteractionContracts");
const { buildBrushHairInteractionBlueprint } = require("./brushHairInteractionBlueprint");
const { mapCurrentBrushHairEpisodeToInteractionSemantics } = require("./currentEpisodeInteractionMapping");
const { buildCrossDomainInteractionFixtures } = require("./crossDomainInteractionFixtures");

const RISK_AUDIT = Object.freeze([
  ["TEMPLATE_RIGIDITY", "MITIGATED_BY_PATTERN_FAMILIES_AND_CONTEXT_SELECTION"],
  ["FALSE_MASTERY", "MITIGATED_BY_EXPLICIT_EVIDENCE_NOT_CREATED"],
  ["PROMPT_DEPENDENCE", "REQUIRES_LONGITUDINAL_EVIDENCE"],
  ["EXCESSIVE_PROMPTING", "REQUIRES_HUMAN_PRODUCT_REVIEW"],
  ["PREMATURE_FADING", "MITIGATED_BY_TRIAL_NOT_COMMIT"],
  ["ACCESSIBILITY_FADING", "PROHIBITED"],
  ["MOTOR_CONCEPT_CONFUSION", "MITIGATED_BY_NODE_SPECIFIC_BOUNDARIES"],
  ["LANGUAGE_CONCEPT_CONFUSION", "UNCERTAINTY_PRESERVED"],
  ["PASSIVE_EXPOSURE_AS_LEARNING", "PROHIBITED"],
  ["SCREEN_PERFORMANCE_AS_REAL_WORLD_PERFORMANCE", "PROHIBITED"],
  ["OVERGENERALIZATION", "MITIGATED_BY_ONE_TYPED_DIMENSION"],
  ["RETENTION_CONTAMINATION", "MITIGATED_BY_BRIEF_UNPRIMED_CHECK"],
  ["OVERSTIMULATION", "REQUIRES_ACCESSIBILITY_AND_PRODUCT_REVIEW"],
  ["INFANTILIZATION", "PROHIBITED_BY_MATURITY_CONSTRAINTS"],
  ["CAREGIVER_BURDEN", "MITIGATED_BY_OPTIONAL_INFORMATION_VALUE_GATE"],
  ["REWARD_INFLATION", "MITIGATED_BY_REINFORCEMENT_ELIGIBILITY"],
  ["INTERACTION_CONTENT_EXPLOSION", "MITIGATED_BY_SMALL_SEMANTIC_GRAMMAR"],
  ["UNSAFE_INDEPENDENCE", "REQUIRES_EXPLICIT_EVIDENCE_AND_REVIEW"],
  ["AMBIGUOUS_JUDGMENT_AS_BINARY", "PROHIBITED; HUMAN_REVIEW_AVAILABLE"],
  ["UNDOCUMENTED_ARCHITECTURE_EXPANSION", "PROHIBITED; REVIEW_FIRST"],
]);
function createInteractionDesignReview() {
  const blueprint = buildBrushHairInteractionBlueprint();
  return createLearningInteractionDesignReview({ blueprint, nodeReviews: blueprint.interactions.map((intent) => ({ targetNodeId: intent.targetNodeId, learnerStateScenario: intent.sourceNodeStateIds, recommendedInteractionId: intent.interactionId, teachingObjective: intent.teachingObjective, learnerAction: intent.learnerAction, evidenceCreated: intent.evidenceCreated, evidenceNotCreated: intent.evidenceNotCreated, scaffolding: { current: intent.currentScaffoldingLevel, trial: intent.trialScaffoldingLevel, action: intent.scaffoldingAction, committed: intent.stateChangeCommitted }, accessibility: intent.accessibilityRequirements, reinforcementEligibility: intent.reinforcementEligibility, caregiverInsightPotential: intent.caregiverInsightPotential, caregiverEvidencePotential: intent.caregiverEvidencePotential, returnabilityDescriptors: intent.returnabilityDescriptors, risks: ["HUMAN_REVIEW_REQUIRED_BEFORE_PRODUCTION_USE"], openQuestions: ["Is this the smallest useful interaction for the stated scenario?", "Are its evidence boundaries acceptable?"] })), currentEpisodeMapping: mapCurrentBrushHairEpisodeToInteractionSemantics(), crossDomainFixtures: buildCrossDomainInteractionFixtures(), riskAudit: RISK_AUDIT.map(([risk, finding]) => ({ risk, finding })), qualitativeOnly: true, recommendationsImplemented: false, providerCalls: 0, storageWrites: 0, evidenceWrites: 0, uiChanges: 0 });
}

module.exports = { RISK_AUDIT, createInteractionDesignReview };
