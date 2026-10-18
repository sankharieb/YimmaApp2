"use strict";

const { deepFreeze } = require("../contracts");

function firstDefined(...values) { return values.find((value) => value !== undefined && value !== null) ?? null; }
function array(value) { return Array.isArray(value) ? [...value] : value == null ? [] : [value]; }
function normalizeProductionLessonForShadowComparison(artifact) {
  if (artifact == null) return null;
  if (typeof artifact !== "object" || Array.isArray(artifact)) throw new Error("INVALID_PRODUCTION_COMPARISON_ARTIFACT");
  const objective = artifact.objective || {};
  const strategies = artifact.teachingStrategies || artifact.teachingStrategy || {};
  const structure = artifact.lessonStructureIntent || artifact.lessonStructure || {};
  const assessment = artifact.assessmentPlan || {};
  const generalization = artifact.generalizationPlan || artifact.generalizationIntent || {};
  const role = artifact.caregiverRoleIntent || artifact.caregiverRole || artifact.caregiverParticipation || {};
  return deepFreeze({
    sourceArtifactType: artifact.contractName || artifact.artifactType || "PRODUCTION_LESSON_SUMMARY",
    targetSkillId: firstDefined(artifact.targetSkillId, objective.skillId),
    targetOutcome: firstDefined(artifact.targetOutcome, objective.targetOutcome, objective.todaysGoal, typeof objective === "string" ? objective : null),
    lessonPurpose: firstDefined(artifact.lessonPurpose, objective.lessonPurpose, structure.lessonPurpose, structure.purpose),
    primaryStrategy: firstDefined(artifact.primaryStrategy, strategies.primaryStrategy, strategies.primaryStrategyId),
    supportingStrategies: array(firstDefined(artifact.supportingStrategies, strategies.supportingStrategies, strategies.secondaryStrategyIds)),
    scaffoldingLevel: firstDefined(artifact.trialScaffolding?.trialLevel, artifact.scaffoldingTrial?.trialLevel, artifact.practicePlan?.scaffoldingLevel, artifact.scaffoldingLevel),
    meaningfulLearnerResponseRequired: firstDefined(artifact.practicePlan?.learnerResponseRequired, structure.meaningfulLearnerResponseRequired),
    passiveExposureOnly: firstDefined(artifact.practicePlan?.passiveExposureOnly, structure.passiveExposureOnly),
    assessmentRequired: firstDefined(artifact.assessmentRequired, Object.keys(assessment).length ? true : null),
    independentResponseRequired: firstDefined(artifact.independentResponseRequired, assessment.independentResponseRequired),
    generalizationIncluded: firstDefined(artifact.generalizationIncluded, generalization.included),
    generalizationVariations: array(firstDefined(artifact.generalizationVariations, generalization.plannedVariations)),
    accessibilityConstraints: array(artifact.accessibilityConstraints),
    presentationConstraints: artifact.presentationConstraints || {},
    acceptableExperienceModalities: array(artifact.acceptableExperienceModalities),
    caregiverRoleRequired: firstDefined(artifact.caregiverRoleRequired, role.required),
    requiresHumanReview: firstDefined(artifact.requiresHumanReview, artifact.reviewRecommendation?.recommended),
    executionAllowed: firstDefined(artifact.candidateExecutionAllowed, artifact.lessonExecutionAllowed, artifact.executionAllowed),
  });
}

module.exports = { normalizeProductionLessonForShadowComparison };
