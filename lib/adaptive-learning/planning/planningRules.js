"use strict";

const { GENERALIZATION_DIMENSIONS } = require("../constants");
const { NEXT_STEP_TO_PURPOSE, FAILURE_EVIDENCE_CODES } = require("./planningConstants");

function unique(values) { return [...new Set(values.filter(Boolean))]; }
function purposeFor(bundle) {
  const category = bundle.nextStepRecommendation.category;
  if (category === "PRACTICE_TARGET_SKILL" && ["INTRODUCED", "EMERGING"].includes(bundle.learnerSkillState.acquisitionState)) return "INITIAL_INSTRUCTION";
  return NEXT_STEP_TO_PURPOSE[category];
}
function activity(instructionalFunction, strategy, purpose, extra = {}) { return { instructionalFunction, strategy, purpose, ...extra }; }
function activitySequence(bundle, purpose, targetSkillId) {
  const strategy = bundle.teachingStrategyRecommendation;
  const scaffold = bundle.scaffoldingRecommendation;
  if (purpose === "HUMAN_REVIEW") return [];
  if (purpose === "ASSESSMENT_FOR_MORE_EVIDENCE") return [activity("PRACTICE", "GUIDED_PRACTICE", "elicit observable target-skill performance", { targetSkillId, scaffoldingLevel: scaffold.currentLevel }), activity("CHECK", strategy.assessmentStrategy || "GUIDED_PRACTICE", "record performance rather than passive completion", { targetSkillId })];
  if (purpose === "SUPPORT_FADE_TRIAL") return [activity("PRACTICE", strategy.primaryStrategy || "GUIDED_PRACTICE", "attempt the target skill at exactly one reduced support level", { targetSkillId, scaffoldingLevel: scaffold.recommendedLevel }), activity("CHECK", strategy.assessmentStrategy || "GUIDED_PRACTICE", "check performance at the trial support level", { targetSkillId })];
  if (purpose === "SUPPORT_RESTORE") return [activity("MODEL", strategy.primaryStrategy || "MODELING", "restore a clear model without erasing prior capability", { targetSkillId }), ...(strategy.supportingStrategies.includes("ERROR_CORRECTION") ? [activity("ADAPT", "ERROR_CORRECTION", "respond to observed difficulty without diagnosing cause", { targetSkillId })] : []), activity("PRACTICE", "GUIDED_PRACTICE", "practice with restored support", { targetSkillId, scaffoldingLevel: scaffold.recommendedLevel }), activity("CHECK", strategy.assessmentStrategy || "GUIDED_PRACTICE", "check response under restored support", { targetSkillId })];
  if (purpose === "PREREQUISITE_REMEDIATION") return [activity("UNDERSTAND", strategy.primaryStrategy || "CONCRETE_EXAMPLE", "establish the explicit prerequisite target", { targetSkillId }), activity("PRACTICE", "GUIDED_PRACTICE", "practice only the selected prerequisite", { targetSkillId, scaffoldingLevel: scaffold.recommendedLevel }), activity("CHECK", "GUIDED_PRACTICE", "collect prerequisite performance evidence", { targetSkillId })];
  if (purpose === "RETRIEVAL_PRACTICE") return [activity("FOCUS", "RETRIEVAL_PRACTICE", "present the target without full re-teaching", { targetSkillId }), activity("CHECK", "RETRIEVAL_PRACTICE", "provide an independent recall or response opportunity", { targetSkillId, scaffoldingLevel: scaffold.recommendedLevel }), activity("INDEPENDENCE", "RETRIEVAL_PRACTICE", "record explicit independence and prompt level", { targetSkillId })];
  if (purpose === "GENERALIZATION_PRACTICE") return [activity("PRACTICE", strategy.generalizationStrategy || strategy.primaryStrategy || "GUIDED_PRACTICE", "perform the established skill with one declared variation", { targetSkillId, scaffoldingLevel: scaffold.recommendedLevel }), activity("GENERALIZE", "GENERALIZATION_PROBE", "probe one typed transfer dimension", { targetSkillId }), activity("CHECK", strategy.assessmentStrategy || "GUIDED_PRACTICE", "record success or difficulty under the declared variation", { targetSkillId })];
  if (purpose === "MAINTENANCE_PRACTICE") return [activity("CHECK", "RETRIEVAL_PRACTICE", "briefly confirm retained performance without full re-teaching", { targetSkillId, scaffoldingLevel: scaffold.recommendedLevel }), activity("REINFORCE", strategy.primaryStrategy || "GUIDED_PRACTICE", "reinforce demonstrated maintained capability", { targetSkillId })];
  const initial = purpose === "INITIAL_INSTRUCTION";
  return [...(initial ? [activity("MODEL", strategy.primaryStrategy, "introduce the target using the recommended teaching strategy", { targetSkillId })] : []), activity("PRACTICE", strategy.primaryStrategy || "GUIDED_PRACTICE", "practice the target skill", { targetSkillId, scaffoldingLevel: scaffold.recommendedLevel }), ...(strategy.supportingStrategies.includes("ERROR_CORRECTION") ? [activity("ADAPT", "ERROR_CORRECTION", "respond to the observed error pattern without diagnosing cause", { targetSkillId })] : []), activity("CHECK", strategy.assessmentStrategy || "GUIDED_PRACTICE", "collect objective-aligned performance evidence", { targetSkillId })];
}
function dimensionPreference(learningGoal) {
  const domain = String(learningGoal.domain).toLowerCase();
  if (domain.includes("daily") || domain.includes("self_care")) return ["materials", "person", "environment", "sequenceVariation", "wording", "representation", "time"];
  if (domain.includes("vocational") || domain.includes("interview")) return ["person", "wording", "environment", "sequenceVariation", "time", "materials", "representation"];
  if (domain.includes("relationship") || domain.includes("social")) return ["wording", "environment", "person", "sequenceVariation", "time", "materials", "representation"];
  if (domain.includes("academic")) return ["representation", "wording", "sequenceVariation", "materials", "time", "environment", "person"];
  return [...GENERALIZATION_DIMENSIONS];
}
function generalizationPlan(bundle, learningGoal, purpose) {
  if (purpose !== "GENERALIZATION_PRACTICE") return { included: false, plannedVariations: [], rule: "ONLY_WHEN_ORCHESTRATOR_RECOMMENDS_GENERALIZATION" };
  const report = bundle.generalizationRecommendation;
  const candidates = unique([...report.failedDimensions, ...report.untestedDimensions]).filter((dimension) => dimension !== "time");
  const dimension = dimensionPreference(learningGoal).find((item) => candidates.includes(item));
  if (!dimension) return { included: false, plannedVariations: [], requiresHumanReview: true, rule: "NO_SAFE_UNTESTED_TRANSFER_DIMENSION" };
  const variationByDimension = { environment: "ALTERNATE_ENVIRONMENT", person: "ALTERNATE_PERSON", wording: "ALTERNATE_WORDING", materials: "ALTERNATE_MATERIAL", representation: "ALTERNATE_REPRESENTATION", sequenceVariation: "CONTROLLED_SEQUENCE_VARIATION", time: "PLANNED_LATER_PROBE" };
  return { included: true, plannedVariations: [{ dimension, variation: variationByDimension[dimension], isNovel: true }], changeCount: 1, preservedSkillId: bundle.skillId, rule: "ONE_TYPED_VARIATION_AT_A_TIME" };
}
function evidenceRequirements(bundle, purpose, targetSkillId, generalization) {
  const scaffold = bundle.scaffoldingRecommendation;
  const common = [{ evidenceType: "PERFORMANCE", targetSkillId, requiredFields: ["correctness", "completionQuality", "independenceLevel", "promptLevel"] }];
  if (purpose === "HUMAN_REVIEW") return [];
  if (purpose === "SUPPORT_FADE_TRIAL") common.push({ condition: "PERFORMANCE_AT_TRIAL_SUPPORT", promptLevel: scaffold.recommendedLevel, restoreRequired: false });
  if (purpose === "RETRIEVAL_PRACTICE") common.push({ condition: "RECALL_WITHOUT_RETEACHING", promptLevel: "INDEPENDENT" });
  if (purpose === "GENERALIZATION_PRACTICE") common.push({ condition: "PERFORMANCE_UNDER_TYPED_VARIATION", generalizationDimensions: generalization.plannedVariations });
  if (purpose === "MAINTENANCE_PRACTICE") common.push({ condition: "LATER_SUCCESS_WITHOUT_FULL_RETEACHING", typedTimeEvidenceRequired: true });
  return common;
}
function assessmentPlan(bundle, purpose, targetSkillId, generalization) {
  const objective = { SUPPORT_FADE_TRIAL: "Can the learner perform at the recommended reduced support level?", SUPPORT_RESTORE: "Can the learner respond successfully with restored support?", RETRIEVAL_PRACTICE: "Can the learner recall or respond without re-teaching?", GENERALIZATION_PRACTICE: "Can the learner perform under the single declared typed variation?", MAINTENANCE_PRACTICE: "Does prior capability remain evident at the planned later check?", ASSESSMENT_FOR_MORE_EVIDENCE: "What observable performance does the learner demonstrate now?", PREREQUISITE_REMEDIATION: "Does the learner demonstrate the selected prerequisite?", HUMAN_REVIEW: "What human decision is required before safe planning can continue?" }[purpose] || "What target-skill performance follows the recommended teaching strategy?";
  return { targetSkillId, objective, strategy: purpose === "HUMAN_REVIEW" ? null : bundle.teachingStrategyRecommendation.assessmentStrategy || "GUIDED_PRACTICE", typedVariation: generalization.plannedVariations[0] || null, completionAloneIsSuccess: false };
}

module.exports = { unique, purposeFor, activitySequence, generalizationPlan, evidenceRequirements, assessmentPlan, FAILURE_EVIDENCE_CODES };
