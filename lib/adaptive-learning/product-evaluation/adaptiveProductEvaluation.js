"use strict";

const { canonicalSha256 } = require("../canonicalSerialization");
const { deepFreeze } = require("../contracts");
const { runShadowAdaptiveLessonPipeline } = require("../shadow/shadowAdaptiveLessonPipeline");
const { CURRENT_BRUSH_HAIR_EPISODE } = require("./brushHairGoldStandard");
const { buildBrushHairLongitudinalCheckpoints } = require("./brushHairLongitudinalFixtures");
const { classifyCheckpointAlignment, classifyCheckpointGaps } = require("./evaluationGapClassifier");
const { buildBrushHairConceptGraph, deriveNodeLearnerStates, recommendConceptTarget, summarizeParentGoal } = require("../concept-graph");
const { synthesizeCaregiverLearningInsight } = require("../caregiver-insight");

function summarizeEvidence(checkpoint) {
  const latest = checkpoint.evidence[checkpoint.evidence.length - 1] || null;
  return { evidenceCount: checkpoint.evidence.length, evidenceIds: checkpoint.evidence.map((item) => item.evidenceId), latestEvidenceId: latest?.evidenceId || null, latestTimestamp: latest?.timestamp || null, subskillIdsPresent: [...new Set(checkpoint.evidence.map((item) => item.subskillId).filter(Boolean))] };
}
function observedBehavior(result) {
  const bundle = result.adaptiveRecommendationBundle;
  return {
    nextStepRecommendation: bundle.nextStepRecommendation.category,
    planPurpose: result.adaptiveLearningPlan.planPurpose,
    lessonPurpose: result.adaptiveLessonIntent.lessonPurpose,
    currentScaffoldingLevel: bundle.scaffoldingRecommendation.currentLevel,
    recommendedTrialLevel: bundle.scaffoldingRecommendation.recommendedTrialLevel,
    scaffoldingAction: bundle.scaffoldingRecommendation.action,
    scaffoldingStateCommitted: bundle.scaffoldingRecommendation.stateChangeCommitted,
    acquisitionState: bundle.learnerSkillState.acquisitionState,
    independenceSignal: bundle.learnerSkillStateDerivationReport.independence.independenceSignal,
    masteryRecommendation: bundle.masteryRecommendation.status,
    generalizationRecommendation: bundle.generalizationRecommendation.status,
    testedGeneralizationDimensions: bundle.learnerSkillStateDerivationReport.generalizationSummary.testedDimensions,
    retentionSignal: bundle.learnerSkillStateDerivationReport.retentionSignal,
    regressionSignal: bundle.learnerSkillStateDerivationReport.regressionSignal,
    requiresHumanReview: result.requiresHumanReview,
    candidateExecutionAllowed: result.adaptiveLessonBlueprintCandidate.candidateExecutionAllowed,
  };
}
function buildCheckpointPacket(checkpoint) {
  const shadow = runShadowAdaptiveLessonPipeline({ ...checkpoint, skillId: checkpoint.targetSkillId, comparisonProductionArtifact: CURRENT_BRUSH_HAIR_EPISODE });
  const conceptGraph = buildBrushHairConceptGraph();
  const nodeLearnerStates = deriveNodeLearnerStates({ graph: conceptGraph, learnerId: checkpoint.learnerId, evidence: checkpoint.evidence });
  const parentGoalSummary = summarizeParentGoal({ graph: conceptGraph, learnerId: checkpoint.learnerId, nodeStates: nodeLearnerStates });
  const conceptTargetRecommendation = recommendConceptTarget({ graph: conceptGraph, learnerId: checkpoint.learnerId, nodeStates: nodeLearnerStates, evidence: checkpoint.evidence, generalizationState: shadow.adaptiveRecommendationBundle.generalizationRecommendation.status });
  const caregiverLearningInsight = synthesizeCaregiverLearningInsight({ graph: conceptGraph, learnerId: checkpoint.learnerId, nodeStates: nodeLearnerStates, parentGoalSummary, recommendation: conceptTargetRecommendation });
  const observedAdaptiveBehavior = observedBehavior(shadow);
  observedAdaptiveBehavior.conceptTargetNodeId = conceptTargetRecommendation.targetNodeId;
  const conceptResult = { conceptGraph, nodeLearnerStates, parentGoalSummary, conceptTargetRecommendation, caregiverLearningInsight };
  const alignmentClassification = classifyCheckpointAlignment(checkpoint, shadow, conceptResult);
  const identifiedGaps = classifyCheckpointGaps(checkpoint, shadow, conceptResult);
  const body = {
    contractName: "AdaptiveProductEvaluationCheckpoint", contractVersion: "1.0.0",
    checkpointId: checkpoint.checkpointId, checkpointName: checkpoint.checkpointName, sequence: checkpoint.sequence,
    learnerId: checkpoint.learnerId, targetSkillId: checkpoint.targetSkillId,
    evidenceSummary: summarizeEvidence(checkpoint),
    derivedLearnerState: shadow.adaptiveRecommendationBundle.learnerSkillState,
    scaffoldingDecision: shadow.adaptiveRecommendationBundle.scaffoldingRecommendation,
    strategyDecision: shadow.adaptiveRecommendationBundle.teachingStrategyRecommendation,
    masteryState: shadow.adaptiveRecommendationBundle.masteryRecommendation,
    generalizationState: shadow.adaptiveRecommendationBundle.generalizationRecommendation,
    nextStepRecommendation: shadow.adaptiveRecommendationBundle.nextStepRecommendation,
    adaptiveLearningPlan: shadow.adaptiveLearningPlan,
    adaptiveLessonIntent: shadow.adaptiveLessonIntent,
    adaptiveLessonBlueprintCandidate: shadow.adaptiveLessonBlueprintCandidate,
    conceptGraphId: conceptGraph.graphId,
    nodeLearnerStates,
    parentGoalSummary,
    conceptTargetRecommendation,
    caregiverLearningInsight,
    expectedGoldStandardBehavior: checkpoint.expectedGoldStandardBehavior,
    observedAdaptiveBehavior,
    alignmentClassification,
    alignmentNotes: [`Expected accepted next steps: ${checkpoint.acceptedNextSteps.join(", ")}.`, `Observed next step: ${observedAdaptiveBehavior.nextStepRecommendation}.`, "Classification is descriptive and does not approve the recommendation."],
    potentialConcerns: identifiedGaps.filter((item) => item.gapClass !== "NO_GAP").map((item) => item.finding),
    identifiedGaps,
    reviewQuestions: ["Is the observed next step pedagogically sensible for this evidence snapshot?", "Does the recommendation preserve the distinction between exposure, supported performance, independence, transfer, and retention?", "What correction, if any, is required before production integration?"],
    humanReview: { state: "NOT_REVIEWED", reviewer: null, reviewedAt: null, notes: null },
    shadowRunId: shadow.shadowRunId,
    productionComparison: shadow.comparisonReport,
    productionInfluence: false, productionMutation: false, persistencePerformed: false, providerCallPerformed: false, adaptiveStateCommitted: false, lessonExecutionPerformed: false,
  };
  return deepFreeze({ evaluationPacketId: `adaptive_product_checkpoint_${canonicalSha256(body).slice(0, 24)}`, ...body });
}
function evaluateBrushHairLongitudinalJourney() { return deepFreeze(buildBrushHairLongitudinalCheckpoints().map(buildCheckpointPacket)); }

module.exports = { buildCheckpointPacket, evaluateBrushHairLongitudinalJourney };
