"use strict";

const { canonicalSha256 } = require("../canonicalSerialization");
const { deepFreeze } = require("../contracts");
const { orchestrateAdaptiveLearning } = require("../orchestrator/adaptiveLearningOrchestrator");
const { synthesizeAdaptiveLearningPlan } = require("../planning/adaptiveLearningPlanSynthesizer");
const { createAdaptiveLessonIntent } = require("../lesson-bridge/adaptivePlanToLessonIntent");
const { createAdaptiveLessonBlueprintCandidate } = require("../lesson-blueprint-compat/adaptiveLessonBlueprintAdapter");
const { SHADOW_CONTRACT_VERSION } = require("./shadowConstants");
const { compareShadowToProduction } = require("./shadowComparison");

function reject(code) { const error = new Error(code); error.code = code; throw error; }
function validateShadowSemanticPreservation(bundle, plan, intent, candidate) {
  if (JSON.stringify(plan.accessibilityConstraints) !== JSON.stringify(intent.accessibilityConstraints) || JSON.stringify(intent.accessibilityConstraints) !== JSON.stringify(candidate.accessibilityConstraints)) reject("SHADOW_ACCESSIBILITY_LOSS");
  if (JSON.stringify(plan.generalizationPlan.plannedVariations) !== JSON.stringify(intent.generalizationIntent.plannedVariations) || JSON.stringify(intent.generalizationIntent) !== JSON.stringify(candidate.generalizationPlan)) reject("SHADOW_GENERALIZATION_LOSS");
  if (plan.requiresHumanReview !== intent.requiresHumanReview || intent.requiresHumanReview !== candidate.requiresHumanReview || intent.lessonExecutionAllowed === false && candidate.candidateExecutionAllowed !== false) reject("SHADOW_REVIEW_GATE_LOSS");
  if (bundle.learnerId !== plan.learnerId || plan.learnerId !== intent.learnerId || intent.learnerId !== candidate.learnerId) reject("SHADOW_IDENTITY_TRACE_LOSS");
  return true;
}
function adaptiveInputOnly(input) {
  const keys = ["learningGoal", "learnerId", "skillId", "evidence", "prerequisiteStates", "currentScaffoldingState", "priorLearnerSkillState", "priorTeachingStrategyPlan", "priorStrategyOutcome", "learnerPreferences", "accessibilityConstraints", "domainMetadata", "goalMetadata", "context"];
  return Object.fromEntries(keys.filter((key) => input[key] !== undefined).map((key) => [key, input[key]]));
}
function runShadowAdaptiveLessonPipeline(input) {
  const adaptiveInput = adaptiveInputOnly(input || {});
  const adaptiveRecommendationBundle = orchestrateAdaptiveLearning(adaptiveInput);
  const adaptiveLearningPlan = synthesizeAdaptiveLearningPlan({ recommendationBundle: adaptiveRecommendationBundle, learningGoal: adaptiveInput.learningGoal, learnerPreferences: adaptiveInput.learnerPreferences, accessibilityConstraints: adaptiveInput.accessibilityConstraints, domainMetadata: adaptiveInput.domainMetadata, prerequisiteSelection: input.prerequisiteSelection });
  const adaptiveLessonIntent = createAdaptiveLessonIntent({ adaptiveLearningPlan, learningGoal: adaptiveInput.learningGoal });
  const adaptiveLessonBlueprintCandidate = createAdaptiveLessonBlueprintCandidate({ lessonIntent: adaptiveLessonIntent, currentLessonBlueprintContractMetadata: input.currentLessonBlueprintContractMetadata });
  validateShadowSemanticPreservation(adaptiveRecommendationBundle, adaptiveLearningPlan, adaptiveLessonIntent, adaptiveLessonBlueprintCandidate);
  if (input.requireExecutableCandidate === true && adaptiveLessonBlueprintCandidate.candidateExecutionAllowed !== true) reject("NON_EXECUTABLE_SHADOW_CANDIDATE");
  const comparisonReport = compareShadowToProduction(adaptiveLessonBlueprintCandidate, input.comparisonProductionArtifact);
  const blockers = [...new Set([...adaptiveRecommendationBundle.blockingConditions, ...adaptiveLearningPlan.blockingConditions, ...adaptiveLessonIntent.blockingConditions, ...adaptiveLessonBlueprintCandidate.blockingConditions])];
  const review = adaptiveLessonBlueprintCandidate.requiresHumanReview;
  const executionTrace = [
    ...adaptiveRecommendationBundle.executionTrace.map((step) => ({ order: step.order, stage: step.engine, inputArtifactIds: step.inputIds, outputArtifactId: step.outputId, importantDecision: step.rulesApplied.join(", ") || "No additional decision recorded.", blockingConditions: blockers, requiresHumanReview: review })),
    { order: 9, stage: "ADAPTIVE_PLAN_SYNTHESIS", inputArtifactIds: [adaptiveRecommendationBundle.bundleId], outputArtifactId: adaptiveLearningPlan.planId, importantDecision: adaptiveLearningPlan.planPurpose, blockingConditions: adaptiveLearningPlan.blockingConditions, requiresHumanReview: adaptiveLearningPlan.requiresHumanReview },
    { order: 10, stage: "LESSON_INTENT_BRIDGE", inputArtifactIds: [adaptiveLearningPlan.planId], outputArtifactId: adaptiveLessonIntent.lessonIntentId, importantDecision: adaptiveLessonIntent.lessonPurpose, blockingConditions: adaptiveLessonIntent.blockingConditions, requiresHumanReview: adaptiveLessonIntent.requiresHumanReview },
    { order: 11, stage: "BLUEPRINT_COMPATIBILITY", inputArtifactIds: [adaptiveLessonIntent.lessonIntentId], outputArtifactId: adaptiveLessonBlueprintCandidate.candidateId, importantDecision: adaptiveLessonBlueprintCandidate.candidateExecutionAllowed ? "CANDIDATE_ELIGIBLE_FOR_FUTURE_REVIEW" : "CANDIDATE_NON_EXECUTABLE", blockingConditions: adaptiveLessonBlueprintCandidate.blockingConditions, requiresHumanReview: adaptiveLessonBlueprintCandidate.requiresHumanReview },
    { order: 12, stage: "SHADOW_COMPARISON", inputArtifactIds: [adaptiveLessonBlueprintCandidate.candidateId], outputArtifactId: comparisonReport.comparisonReportId, importantDecision: comparisonReport.overallClassification, blockingConditions: blockers, requiresHumanReview: review },
  ];
  const warnings = [!input.comparisonProductionArtifact ? "NO_PRODUCTION_ARTIFACT_SUPPLIED" : null, !adaptiveLessonBlueprintCandidate.candidateExecutionAllowed ? "SHADOW_CANDIDATE_NON_EXECUTABLE" : null].filter(Boolean);
  const body = {
    contractName: "ShadowAdaptiveLessonResult", contractVersion: SHADOW_CONTRACT_VERSION,
    learnerId: adaptiveInput.learnerId, learningGoalId: adaptiveInput.learningGoal.learningGoalId, skillId: adaptiveInput.skillId,
    adaptiveRecommendationBundle, adaptiveLearningPlan, adaptiveLessonIntent, adaptiveLessonBlueprintCandidate,
    comparisonReport, executionTrace, warnings, blockingConditions: blockers, requiresHumanReview: review,
    productionInfluence: false, productionMutation: false, persistencePerformed: false, providerCallPerformed: false,
  };
  return deepFreeze({ shadowRunId: `shadow_adaptive_lesson_${canonicalSha256(body).slice(0, 24)}`, ...body });
}

module.exports = { runShadowAdaptiveLessonPipeline, validateShadowSemanticPreservation };
