"use strict";

const {
  createLearningGoal, createLearnerSkillState, createTeachingStrategyPlan,
  createScaffoldingState, createLearningEvidence, createMasteryState, createGeneralizationState,
} = require("../contracts");
const { assertValidFixtureBundle } = require("../validators");

const FIXED_TIME = "2026-01-15T12:00:00.000Z";

function buildFixture(config) {
  const learnerId = `fixture_learner_${config.slug}`;
  const primarySkillId = config.targetSkillIds[0];
  const goal = createLearningGoal({
    learnerId, goalStatement: config.goalStatement, domain: config.domain,
    targetSkillIds: config.targetSkillIds, targetConceptIds: config.targetConceptIds || [],
    desiredFunctionalOutcome: config.functionalOutcome, priority: "NORMAL", status: "ACTIVE",
    provenance: { source: "deterministic_architecture_fixture", phase: "2.19A" }, requester: "caregiver",
    prerequisiteGoalIds: [], prerequisiteSkillIds: config.prerequisiteSkillIds || [], subgoalIds: config.subgoalIds || [],
    successDefinition: config.successDefinition,
    generalizationRequirements: { dimensions: config.generalizationDimensions, minimumDistinctTypedProbes: 2 },
    presentationConstraints: config.presentationConstraints,
    createdAt: FIXED_TIME, reviewAt: "2026-02-15T12:00:00.000Z", associatedMissionIds: [],
  });

  const evidence = createLearningEvidence({
    learnerId, learningGoalId: goal.learningGoalId, skillId: primarySkillId, subskillId: config.subskillId || null,
    evidenceType: config.evidenceType || "OBSERVATION", missionId: null, episodeId: null,
    attemptId: `attempt_${config.slug}_1`, sessionId: `session_${config.slug}_1`,
    observer: { type: config.observerType || "caregiver", observerId: `fixture_observer_${config.slug}` }, timestamp: FIXED_TIME,
    environment: config.environment, context: config.context, taskVariant: config.taskVariant,
    response: config.response, correctness: config.correctness || "OBSERVED_SUCCESS",
    completionQuality: config.completionQuality || "SUCCESSFUL", independenceLevel: config.independenceLevel || "WITH_SUPPORT",
    promptLevel: config.promptLevel, sequenceDetails: { observedSteps: config.observedSteps || [], orderAccurate: config.orderAccurate !== false },
    errorDetails: { observedSignals: config.errorSignals || [], interpretationStatus: "NOT_DIAGNOSED" },
    engagementSignals: config.engagementSignals || ["ENGAGED"], regulationSignals: config.regulationSignals || ["REGULATED"],
    confidence: 0.8, sourceArtifact: { type: "structured_fixture_observation", id: `source_${config.slug}_1` },
    caregiverConfirmed: config.observerType !== "system", provenance: { factType: "OBSERVED_FACT", derivedInterpretations: [] },
    privacyMetadata: { containsPersonalMedia: false, retentionClass: "TEST_FIXTURE" },
    generalizationDimensions: [],
  });

  const scaffolding = createScaffoldingState({ learnerId, skillId: primarySkillId,
    currentLevel: config.scaffoldingLevel, previousLevel: config.previousScaffoldingLevel || null,
    contextSpecificity: config.contextSpecificity, supportingEvidenceIds: [evidence.evidenceId],
    fadeRecommendation: config.fadeRecommendation, restoreRecommendation: "Restore the previous documented level after repeated observed difficulty.",
    lastChangedAt: FIXED_TIME, decisionProvenance: "architecture_fixture_not_production_decision", version: 1 });

  const mastery = createMasteryState({ learnerId, skillId: primarySkillId,
    acquisition: "OBSERVED_IN_FIXTURE", consistency: "INSUFFICIENT_LONGITUDINAL_EVIDENCE",
    independence: config.masteryIndependence || "SUPPORTED", retention: "NOT_ASSESSED",
    prerequisiteIntegrity: config.prerequisiteSkillIds?.length ? "PREREQUISITES_REFERENCED_NOT_INFERRED" : "NO_DECLARED_PREREQUISITES",
    evidenceSufficiency: "INSUFFICIENT_FOR_MASTERY", maintenanceNeed: "NOT_YET_DETERMINED",
    status: config.masteryStatus || "DEVELOPING", evidenceIds: [evidence.evidenceId],
    conclusionProvenance: "deterministic_fixture_no_scoring_formula", version: 1 });

  const generalization = createGeneralizationState({ learnerId, skillId: primarySkillId,
    plannedProbeDimensions: config.generalizationDimensions, attemptedProbeIds: [], successfulDimensions: [], unsuccessfulDimensions: [],
    evidenceIds: [], status: "NOT_TESTED", version: 1 });

  const skillState = createLearnerSkillState({ learnerId, skillId: primarySkillId,
    acquisitionState: config.acquisitionState || "DEVELOPING", cognitiveComplexityDemonstrated: config.complexity,
    readinessState: "READY_WITH_SUPPORT", prerequisiteState: { declaredSkillIds: config.prerequisiteSkillIds || [], inferencePerformed: false },
    scaffoldingStateId: scaffolding.scaffoldingStateId, evidenceIds: [evidence.evidenceId],
    masteryStateId: mastery.masteryStateId, generalizationStateId: generalization.generalizationStateId,
    regressionState: "NO_SIGNAL", maintenanceState: "NOT_DUE", confidence: 0.8,
    confidenceProvenance: "fixture_observation_confidence_not_mastery_score", lastPracticedAt: FIXED_TIME,
    lastAssessedAt: FIXED_TIME, lastIndependentSuccessAt: config.independenceLevel === "INDEPENDENT" ? FIXED_TIME : null, version: 1 });

  const strategy = createTeachingStrategyPlan({ learningGoalId: goal.learningGoalId,
    learnerSkillStateSnapshotRef: skillState.learnerSkillStateId, targetSkillIds: config.targetSkillIds,
    selectedStrategyTypes: config.strategies, selectionRationale: config.strategyRationale,
    cognitiveDemand: config.complexity, prerequisiteResponse: config.prerequisiteResponse,
    instructionalFunctions: config.functions, practiceMode: config.practiceMode,
    assessmentMethod: config.assessmentMethod, errorCorrectionApproach: config.errorCorrectionApproach,
    generalizationProbe: { typedDimensions: config.generalizationDimensions, status: "PLANNED_NOT_EXECUTED" },
    reinforcementApproach: config.reinforcementApproach, acceptableExperienceModalities: config.modalities,
    exitConditions: ["Collect sufficient structured evidence or stop safely."],
    reviewConditions: ["Review after difficulty, new evidence, or scheduled reassessment."], version: 1 });

  return assertValidFixtureBundle({ fixtureId: `adaptive_fixture_${config.slug}_v1`, learningGoal: goal,
    learnerSkillStates: [skillState], strategyPlans: [strategy], scaffoldingStates: [scaffolding],
    evidence: [evidence], masteryStates: [mastery], generalizationStates: [generalization] });
}

module.exports = { buildFixture, FIXED_TIME };
