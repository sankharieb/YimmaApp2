"use strict";

const { canonicalSha256 } = require("../canonicalSerialization");
const { deepFreeze } = require("../contracts");
const { CANDIDATE_CONTRACT_VERSION, CANDIDATE_STATUS } = require("./lessonBlueprintCompatibilityConstants");
const { createCompatibilityReport } = require("./lessonBlueprintCompatibilityRules");
const { validateCandidateInput, validateCandidatePreservation } = require("./lessonBlueprintCompatibilityValidator");

const SAFE_NATIVE_TRIGGER_MAP = Object.freeze({ NO_RESPONSE: "no_response" });

function createAdaptiveLessonBlueprintCandidate(input) {
  const { intent, unsupportedRequiredFields } = validateCandidateInput(input);
  const compatibilityReport = createCompatibilityReport(unsupportedRequiredFields);
  const candidateExecutionAllowed = intent.lessonExecutionAllowed === true && compatibilityReport.allRequiredFieldsSupported;
  const trialScaffolding = { ...intent.trialScaffoldingLevel, commitOnLessonCreation: false };
  const adaptationSignalsToObserve = intent.difficultySignalsToObserve.map((entry) => ({
    ...entry,
    nativeTriggerType: SAFE_NATIVE_TRIGGER_MAP[entry.signal] || null,
    compatibilityMode: SAFE_NATIVE_TRIGGER_MAP[entry.signal] ? "NATIVE" : "EXTENSION_REQUIRED",
  }));
  const body = {
    contractName: "AdaptiveLessonBlueprintCandidate",
    contractVersion: CANDIDATE_CONTRACT_VERSION,
    candidateStatus: CANDIDATE_STATUS,
    learnerId: intent.learnerId,
    learningGoalId: intent.learningGoalId,
    targetSkillId: intent.targetSkillId,
    originalTargetSkillId: intent.originalTargetSkillId,
    objective: { skillId: intent.targetSkillId, targetOutcome: intent.targetOutcome, lessonPurpose: intent.lessonPurpose },
    targetOutcome: intent.targetOutcome,
    lessonPurpose: intent.lessonPurpose,
    instructionalFunctions: [...intent.instructionalFunctions],
    teachingStrategies: { primaryStrategy: intent.primaryStrategy, supportingStrategies: [...intent.supportingStrategies], instructionalFunctions: [...intent.instructionalFunctions] },
    primaryStrategy: intent.primaryStrategy,
    supportingStrategies: [...intent.supportingStrategies],
    lessonStructureIntent: { lessonPurpose: intent.lessonPurpose, meaningfulLearnerResponseRequired: intent.practiceIntent.learnerResponseRequired, passiveExposureOnlyForbidden: intent.practiceIntent.passiveExposureOnlyForbidden, instructionalFunctions: [...intent.instructionalFunctions] },
    practicePlan: intent.practiceIntent,
    assessmentPlan: intent.assessmentIntent,
    reinforcementPlan: intent.reinforcementIntent,
    trialScaffolding,
    generalizationPlan: intent.generalizationIntent,
    accessibilityConstraints: intent.accessibilityConstraints,
    presentationConstraints: intent.presentationConstraints,
    acceptableExperienceModalities: [...intent.acceptableExperienceModalities],
    caregiverRoleIntent: { required: false, responsibilities: [], source: "NO_EXPLICIT_CAREGIVER_ROLE_IN_SOURCE_INTENT" },
    adaptationSignalsToObserve,
    evidenceToCollect: intent.evidenceToCollect,
    prerequisiteMode: intent.prerequisiteMode,
    blockingConditions: [...intent.blockingConditions],
    requiresHumanReview: intent.requiresHumanReview,
    reviewReasons: [...intent.reviewReasons],
    lessonExecutionAllowed: intent.lessonExecutionAllowed,
    candidateExecutionAllowed,
    sourceLessonIntentId: intent.lessonIntentId,
    sourceAdaptiveLearningPlanId: intent.sourceAdaptiveLearningPlanId,
    upstreamMetadataRef: { lessonIntentId: intent.lessonIntentId, adaptiveLearningPlanId: intent.sourceAdaptiveLearningPlanId, fullAdaptiveReasoningEmbedded: false },
    compatibilityReport,
    createdAt: intent.createdAt,
    productionActive: false,
    lessonBlueprintCreated: false,
    missionCreated: false,
    providerCallPerformed: false,
    persistencePerformed: false,
  };
  const candidate = { candidateId: `adaptive_lesson_blueprint_candidate_${canonicalSha256(body).slice(0, 24)}`, ...body };
  validateCandidatePreservation(candidate, intent);
  return deepFreeze(candidate);
}

module.exports = { createAdaptiveLessonBlueprintCandidate };
