"use strict";

const { buildOrchestratorScenarios } = require("../orchestrator/orchestratorFixtures");

function productionSummary(targetSkillId, patch = {}) {
  return { artifactType: "SHADOW_COMPARISON_FIXTURE", targetSkillId, targetOutcome: `Collect meaningful evidence for ${targetSkillId}.`, lessonPurpose: "SUPPORTED_PERFORMANCE_OPPORTUNITY", primaryStrategy: "GUIDED_PRACTICE", supportingStrategies: [], scaffoldingLevel: "VERBAL_PROMPT", practicePlan: { learnerResponseRequired: true }, assessmentRequired: true, generalizationIncluded: false, generalizationVariations: [], accessibilityConstraints: [], presentationConstraints: {}, acceptableExperienceModalities: ["VISUAL_EPISODE"], caregiverRoleRequired: false, requiresHumanReview: false, executionAllowed: true, ...patch };
}
function buildShadowAdaptiveLessonScenarios() {
  const source = buildOrchestratorScenarios();
  return Object.freeze({
    brushNew: Object.freeze({ ...source.brushNew, comparisonProductionArtifact: productionSummary(source.brushNew.skillId, { lessonPurpose: "INTRODUCE_AND_MODEL_TARGET", primaryStrategy: "DEMONSTRATION", practicePlan: { learnerResponseRequired: false }, assessmentRequired: false }) }),
    brushFade: Object.freeze({ ...source.brushFade, comparisonProductionArtifact: productionSummary(source.brushFade.skillId, { lessonPurpose: "INTRODUCE_AND_MODEL_TARGET", primaryStrategy: "MODELING", scaffoldingLevel: "VERBAL_PROMPT", accessibilityConstraints: [...source.brushFade.learnerPreferences.accessibilitySupports, ...source.brushFade.accessibilityConstraints.accessibilitySupports] }) }),
    brushContext: Object.freeze({ ...source.brushContextBound, comparisonProductionArtifact: productionSummary(source.brushContextBound.skillId, { lessonPurpose: "SUPPORTED_PERFORMANCE_OPPORTUNITY", generalizationIncluded: false }) }),
    brushRegression: Object.freeze({ ...source.brushRegression, comparisonProductionArtifact: productionSummary(source.brushRegression.skillId, { lessonPurpose: "LOWER_SUPPORT_TRIAL", scaffoldingLevel: "INDEPENDENT", executionAllowed: true }) }),
    additionBeginner: Object.freeze({ ...source.additionBeginner, comparisonProductionArtifact: productionSummary(source.additionBeginner.skillId, { primaryStrategy: "CONCRETE_EXAMPLE", supportingStrategies: ["VISUAL_EXPLANATION", "GUIDED_PRACTICE"], scaffoldingLevel: "VISUAL_PROMPT", acceptableExperienceModalities: ["VISUAL_MANIPULATIVE", "INTERACTIVE_EXERCISE"] }) }),
    additionRetrieval: Object.freeze({ ...source.additionRetention, comparisonProductionArtifact: productionSummary(source.additionRetention.skillId, { lessonPurpose: "INTRODUCE_AND_MODEL_TARGET", primaryStrategy: "MODELING", scaffoldingLevel: "FULL_MODEL" }) }),
    algebraPrerequisite: Object.freeze({ ...source.algebraPrerequisite, comparisonProductionArtifact: productionSummary(source.algebraPrerequisite.skillId, { targetSkillId: source.algebraPrerequisite.skillId, lessonPurpose: "SUPPORTED_PERFORMANCE_OPPORTUNITY" }) }),
    algebraMisconception: Object.freeze({ ...source.algebraMisconception, comparisonProductionArtifact: productionSummary(source.algebraMisconception.skillId, { primaryStrategy: "VISUAL_EXPLANATION", supportingStrategies: [], scaffoldingLevel: "FULL_MODEL" }) }),
    interview: Object.freeze({ ...source.interviewLater, domainMetadata: { presentationMaturity: "VOCATIONAL_ADULT_APPROPRIATE" }, comparisonProductionArtifact: productionSummary(source.interviewLater.skillId, { primaryStrategy: "VISUAL_EXPLANATION", acceptableExperienceModalities: ["VISUAL_EPISODE"], presentationConstraints: { presentationMaturity: "VOCATIONAL_ADULT_APPROPRIATE" } }) }),
    relationship: Object.freeze({ ...source.relationship, domainMetadata: { presentationMaturity: "MATURE_RELATIONSHIP_JUDGMENT" }, comparisonProductionArtifact: productionSummary(source.relationship.skillId, { lessonPurpose: "SUPPORTED_PERFORMANCE_OPPORTUNITY", presentationConstraints: { presentationMaturity: "CHILD_FRIENDLY" }, executionAllowed: true }) }),
    maintenance: Object.freeze({ ...source.maintenance, comparisonProductionArtifact: productionSummary(source.maintenance.skillId, { lessonPurpose: "INTRODUCE_AND_MODEL_TARGET", primaryStrategy: "MODELING", scaffoldingLevel: "FULL_MODEL" }) }),
  });
}

module.exports = { buildShadowAdaptiveLessonScenarios, productionSummary };
