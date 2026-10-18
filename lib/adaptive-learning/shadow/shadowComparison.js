"use strict";

const { canonicalSerialize, canonicalSha256 } = require("../canonicalSerialization");
const { deepFreeze } = require("../contracts");
const { COMPARISON_DIMENSIONS } = require("./shadowConstants");
const { normalizeProductionLessonForShadowComparison } = require("./productionLessonNormalizer");

function normalized(value) { if (Array.isArray(value)) return value.map(normalized).sort((a, b) => canonicalSerialize(a).localeCompare(canonicalSerialize(b))); if (value && typeof value === "object") return Object.fromEntries(Object.keys(value).sort().map((key) => [key, normalized(value[key])])); return value; }
function equal(a, b) { return canonicalSerialize(normalized(a)) === canonicalSerialize(normalized(b)); }
function row(dimension, adaptiveValue, productionValue, classification, explanation) { return { dimension, adaptiveValue, productionValue, classification, explanation }; }
function compareRequired(dimension, adaptiveValue, productionValue) { if (productionValue == null) return row(dimension, adaptiveValue, productionValue, "NOT_COMPARABLE", "Production artifact does not expose this semantic field."); return equal(adaptiveValue, productionValue) ? row(dimension, adaptiveValue, productionValue, "MATCH", "Semantic values match after normalization.") : row(dimension, adaptiveValue, productionValue, "MATERIAL_DIFFERENCE", "Semantic values differ materially."); }

function compareShadowToProduction(candidate, artifact) {
  const production = normalizeProductionLessonForShadowComparison(artifact);
  if (!production) {
    const dimensions = COMPARISON_DIMENSIONS.map((dimension) => row(dimension, null, null, "NO_PRODUCTION_ARTIFACT", "No production artifact was supplied."));
    const body = { productionArtifactSupplied: false, overallClassification: "NO_PRODUCTION_ARTIFACT", dimensions, humanReadableSummary: `Adaptive next step: ${candidate.targetSkillId}; purpose: ${candidate.lessonPurpose}; support: ${candidate.trialScaffolding.trialLevel}; no production artifact supplied for semantic comparison.` };
    return deepFreeze({ comparisonReportId: `shadow_comparison_${canonicalSha256(body).slice(0, 24)}`, ...body });
  }
  const adaptiveStrategies = [candidate.primaryStrategy, ...candidate.supportingStrategies].filter(Boolean);
  const productionStrategies = [production.primaryStrategy, ...production.supportingStrategies].filter(Boolean);
  const strategyClass = equal(adaptiveStrategies, productionStrategies) ? "MATCH" : candidate.primaryStrategy && productionStrategies.includes(candidate.primaryStrategy) ? "COMPATIBLE_DIFFERENCE" : "MATERIAL_DIFFERENCE";
  const adaptiveGeneralization = { included: candidate.generalizationPlan.included, variations: candidate.generalizationPlan.plannedVariations };
  const productionGeneralization = { included: production.generalizationIncluded, variations: production.generalizationVariations };
  const generalizationClass = candidate.generalizationPlan.included && !production.generalizationIncluded ? "PRODUCTION_MISSING_ADAPTIVE_REQUIREMENT" : equal(adaptiveGeneralization, productionGeneralization) ? "MATCH" : "COMPATIBLE_DIFFERENCE";
  const accessibilityClass = candidate.accessibilityConstraints.length && !production.accessibilityConstraints.length ? "PRODUCTION_MISSING_ADAPTIVE_REQUIREMENT" : equal(candidate.accessibilityConstraints, production.accessibilityConstraints) ? "MATCH" : "COMPATIBLE_DIFFERENCE";
  const practiceClass = candidate.practicePlan.learnerResponseRequired === true && production.meaningfulLearnerResponseRequired === false ? "PRODUCTION_MISSING_ADAPTIVE_REQUIREMENT" : production.meaningfulLearnerResponseRequired == null ? "NOT_COMPARABLE" : candidate.practicePlan.learnerResponseRequired === production.meaningfulLearnerResponseRequired ? "MATCH" : "COMPATIBLE_DIFFERENCE";
  const assessmentClass = candidate.assessmentPlan && production.assessmentRequired === false ? "PRODUCTION_MISSING_ADAPTIVE_REQUIREMENT" : production.assessmentRequired == null ? "NOT_COMPARABLE" : "MATCH";
  const maturityAdaptive = candidate.presentationConstraints.presentationMaturity || null;
  const maturityProduction = production.presentationConstraints.presentationMaturity || null;
  const maturityClass = maturityAdaptive == null && maturityProduction == null ? "MATCH" : maturityProduction == null ? "NOT_COMPARABLE" : maturityAdaptive === maturityProduction ? "MATCH" : "MATERIAL_DIFFERENCE";
  const modalityOverlap = candidate.acceptableExperienceModalities.filter((item) => production.acceptableExperienceModalities.includes(item));
  const modalityClass = !production.acceptableExperienceModalities.length ? "NOT_COMPARABLE" : equal(candidate.acceptableExperienceModalities, production.acceptableExperienceModalities) ? "MATCH" : modalityOverlap.length ? "COMPATIBLE_DIFFERENCE" : "MATERIAL_DIFFERENCE";
  const blockedVsExecutable = candidate.candidateExecutionAllowed === false && production.executionAllowed === true;
  const dimensions = [
    compareRequired("targetSkill", candidate.targetSkillId, production.targetSkillId),
    production.targetOutcome == null ? row("lessonObjective", candidate.targetOutcome, null, "NOT_COMPARABLE", "Production objective is unavailable.") : equal(candidate.targetOutcome, production.targetOutcome) ? row("lessonObjective", candidate.targetOutcome, production.targetOutcome, "MATCH", "Objectives match.") : row("lessonObjective", candidate.targetOutcome, production.targetOutcome, "COMPATIBLE_DIFFERENCE", "Objectives differ textually and require human semantic review."),
    compareRequired("lessonPurpose", candidate.lessonPurpose, production.lessonPurpose),
    row("teachingStrategy", adaptiveStrategies, productionStrategies, strategyClass, "Strategy sets compared without treating order as meaningful."),
    compareRequired("scaffoldingSupportLevel", candidate.trialScaffolding.trialLevel, production.scaffoldingLevel),
    row("practiceRequirement", candidate.practicePlan.learnerResponseRequired, production.meaningfulLearnerResponseRequired, practiceClass, "Meaningful learner-response requirements compared."),
    row("assessmentRequirement", true, production.assessmentRequired, assessmentClass, "Observable assessment requirement compared."),
    row("generalizationRequirement", adaptiveGeneralization, productionGeneralization, generalizationClass, "Typed generalization requirements compared exactly."),
    row("accessibilityConstraints", candidate.accessibilityConstraints, production.accessibilityConstraints, accessibilityClass, "Accessibility constraints compared without fading or reinterpretation."),
    row("presentationMaturity", maturityAdaptive, maturityProduction, maturityClass, "Presentation maturity compared independently of media style."),
    row("acceptableModalities", candidate.acceptableExperienceModalities, production.acceptableExperienceModalities, modalityClass, "Allowed modality sets compared without selecting a provider."),
    production.caregiverRoleRequired == null ? row("caregiverRole", candidate.caregiverRoleIntent.required, null, "NOT_COMPARABLE", "Production caregiver role is unavailable.") : row("caregiverRole", candidate.caregiverRoleIntent.required, production.caregiverRoleRequired, candidate.caregiverRoleIntent.required === production.caregiverRoleRequired ? "MATCH" : "COMPATIBLE_DIFFERENCE", "Caregiver participation requirement compared."),
    row("humanReviewRequirement", candidate.requiresHumanReview, production.requiresHumanReview, blockedVsExecutable ? "ADAPTIVE_BLOCKED_PRODUCTION_EXECUTABLE" : production.requiresHumanReview == null ? "NOT_COMPARABLE" : candidate.requiresHumanReview === production.requiresHumanReview ? "MATCH" : "MATERIAL_DIFFERENCE", "Human-review gates compared without changing either system."),
    row("executionEligibility", candidate.candidateExecutionAllowed, production.executionAllowed, blockedVsExecutable ? "ADAPTIVE_BLOCKED_PRODUCTION_EXECUTABLE" : production.executionAllowed == null ? "NOT_COMPARABLE" : candidate.candidateExecutionAllowed === production.executionAllowed ? "MATCH" : "MATERIAL_DIFFERENCE", "Execution eligibility compared; adaptive authority remains zero."),
  ];
  const priority = ["ADAPTIVE_BLOCKED_PRODUCTION_EXECUTABLE", "MATERIAL_DIFFERENCE", "PRODUCTION_MISSING_ADAPTIVE_REQUIREMENT", "COMPATIBLE_DIFFERENCE", "NOT_COMPARABLE", "MATCH"];
  const overallClassification = priority.find((state) => dimensions.some((item) => item.classification === state));
  const differences = dimensions.filter((item) => item.classification !== "MATCH").map((item) => `${item.dimension}: ${item.classification}`);
  const humanReadableSummary = `Adaptive next step: ${candidate.targetSkillId}; purpose: ${candidate.lessonPurpose}; support: ${candidate.trialScaffolding.trialLevel}; strategy: ${candidate.primaryStrategy || "review required"}; assessment required: yes; generalization: ${candidate.generalizationPlan.included ? "yes" : "no"}; review required: ${candidate.requiresHumanReview ? "yes" : "no"}. Production comparison: ${overallClassification}. Differences: ${differences.join("; ") || "none"}.`;
  const body = { productionArtifactSupplied: true, normalizedProductionArtifact: production, overallClassification, dimensions, humanReadableSummary };
  return deepFreeze({ comparisonReportId: `shadow_comparison_${canonicalSha256(body).slice(0, 24)}`, ...body });
}

module.exports = { compareShadowToProduction };
