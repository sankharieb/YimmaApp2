"use strict";

const { deepFreeze } = require("../contracts");
const { REQUIRED_EXECUTION_FIELDS } = require("./lessonBlueprintCompatibilityConstants");

const definitions = [
  ["learnerId", "childId", "NATIVE", "Learner identity maps to the current child identity field."],
  ["targetSkillId", "targetSkillId/objective.skillId", "NATIVE", "The selected lesson target remains authoritative."],
  ["objective", "objective", "NATIVE", "Target outcome can populate the semantic objective without invoking selection."],
  ["targetOutcome", "objective.todaysGoal", "NATIVE", "The source outcome remains the candidate objective text."],
  ["teachingStrategies", "teachingStrategy/instructionalStrategy", "NATIVE", "Strategy identities can be represented without selecting new strategies."],
  ["primaryStrategy", "teachingStrategy.primaryStrategyId", "NATIVE", "The source primary strategy is retained without reselection."],
  ["supportingStrategies", "teachingStrategy.secondaryStrategyIds", "NATIVE", "The source supporting strategies are retained without reselection."],
  ["practicePlan", "lessonStructure.practiceOpportunities", "NATIVE", "Semantic practice requirements are compatible without generating scenes."],
  ["assessmentPlan", "assessmentPlan/completionCriteria", "NATIVE", "Observable assessment requirements map to the current assessment boundary."],
  ["reinforcementPlan", "reinforcementPlan", "NATIVE", "Only source-requested pedagogical reinforcement is retained."],
  ["adaptationSignalsToObserve", "adaptationRules", "NATIVE", "Signals remain observations; only exact safe trigger mappings are identified."],
  ["caregiverRoleIntent", "caregiverRole", "NATIVE", "An explicit no-required-role intent is representable without inventing participation."],
  ["prerequisiteMode", "prerequisiteStatus/objective", "NATIVE", "Prerequisite target and original target remain distinct."],
  ["requiresHumanReview", "reviewRecommendation.recommended", "NATIVE", "Review gating maps directly."],
  ["learningGoalId", null, "EXTENSION_REQUIRED", "Current LessonBlueprint has no learning-goal reference."],
  ["originalTargetSkillId", null, "EXTENSION_REQUIRED", "Original blocked targets require typed extension metadata."],
  ["lessonPurpose", "objective.todaysGoal/lessonStructure", "EXTENSION_REQUIRED", "Purpose must remain explicit rather than inferred from scenes."],
  ["instructionalFunctions", "instructionalStrategy/lessonStructure", "EXTENSION_REQUIRED", "Current strategy structures do not preserve instructional functions."],
  ["lessonStructureIntent", "lessonStructure", "EXTENSION_REQUIRED", "Semantic structure intent must not be converted into scenes here."],
  ["trialScaffolding", null, "EXTENSION_REQUIRED", "Current contract cannot represent a trial without implying committed state."],
  ["generalizationPlan", null, "EXTENSION_REQUIRED", "Typed generalization has no native current field."],
  ["accessibilityConstraints", null, "EXTENSION_REQUIRED", "Accessibility constraints require a non-fading extension boundary."],
  ["presentationConstraints", null, "EXTENSION_REQUIRED", "Maturity and privacy constraints have no current native field."],
  ["acceptableExperienceModalities", null, "EXTENSION_REQUIRED", "Allowed modalities must remain a list, not a renderer selection."],
  ["blockingConditions", "reviewRecommendation", "EXTENSION_REQUIRED", "Structured blockers cannot safely be flattened."],
  ["reviewReasons", "reviewRecommendation.reason", "EXTENSION_REQUIRED", "Multiple structured reasons require extension metadata."],
  ["evidenceToCollect", "assessmentPlan.evidenceTypes/successCriteria", "EXTENSION_REQUIRED", "Canonical evidence requirements need vocabulary adaptation."],
  ["sourceLessonIntentId", null, "UPSTREAM_ONLY", "Source intent lineage remains upstream."],
  ["sourceAdaptiveLearningPlanId", null, "UPSTREAM_ONLY", "Source adaptive-plan lineage remains upstream."],
  ["upstreamMetadataRef", null, "UPSTREAM_ONLY", "Reasoning artifacts remain referenced rather than embedded."],
  ["lessonExecutionAllowed", null, "UPSTREAM_ONLY", "The upstream execution gate must be enforced before Lesson Brain."],
  ["candidateExecutionAllowed", null, "UPSTREAM_ONLY", "Compatibility may only narrow, never widen, execution eligibility."],
  ["compatibilityReport", null, "UPSTREAM_ONLY", "Field-level audit data is not a production blueprint field."],
  ["candidateId", null, "UPSTREAM_ONLY", "Candidate identity cannot be mistaken for a blueprint identity."],
  ["contractName", null, "UPSTREAM_ONLY", "Candidate contract identity remains separate from LessonBlueprint."],
  ["contractVersion", null, "UPSTREAM_ONLY", "Candidate version is independent of the active blueprint version."],
  ["candidateStatus", null, "UPSTREAM_ONLY", "Inactive status must not enter production blueprint data."],
  ["createdAt", "generatedAt/producedAt", "UPSTREAM_ONLY", "Source time is provenance and must not impersonate generation time."],
  ["productionActive", null, "UPSTREAM_ONLY", "Inactive state remains outside LessonBlueprint."],
  ["lessonBlueprintCreated", null, "UPSTREAM_ONLY", "No production action belongs in the candidate mapping."],
  ["missionCreated", null, "UPSTREAM_ONLY", "No mission action belongs in the candidate mapping."],
  ["providerCallPerformed", null, "UPSTREAM_ONLY", "No provider action belongs in the candidate mapping."],
  ["persistencePerformed", null, "UPSTREAM_ONLY", "No persistence action belongs in the candidate mapping."],
];

const COMPATIBILITY_RULES = deepFreeze(definitions.map(([candidateField, lessonBlueprintField, mode, rationale]) => ({
  candidateField, lessonBlueprintField, mode, requiredForExecution: REQUIRED_EXECUTION_FIELDS.includes(candidateField), rationale,
})));

function createCompatibilityReport(unsupportedRequiredFields = []) {
  const unsupported = new Set(unsupportedRequiredFields);
  const fields = COMPATIBILITY_RULES.map((rule) => unsupported.has(rule.candidateField) ? { ...rule, mode: "UNSUPPORTED", rationale: "Current contract metadata marks this required field unsupported." } : rule);
  const unsupportedRequired = fields.filter((row) => row.mode === "UNSUPPORTED" && row.requiredForExecution).map((row) => row.candidateField);
  return {
    reportId: "adaptive_lesson_blueprint_compatibility_v1",
    auditedLessonBlueprintContractVersion: "1.0.0",
    fields,
    classificationCounts: Object.fromEntries(["NATIVE", "EXTENSION_REQUIRED", "UPSTREAM_ONLY", "UNSUPPORTED"].map((mode) => [mode, fields.filter((row) => row.mode === mode).length])),
    unsupportedRequiredFields: unsupportedRequired,
    allRequiredFieldsSupported: unsupportedRequired.length === 0,
  };
}

module.exports = { COMPATIBILITY_RULES, createCompatibilityReport };
