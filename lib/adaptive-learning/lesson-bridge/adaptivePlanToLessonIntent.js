"use strict";

const { canonicalSha256 } = require("../canonicalSerialization");
const { deepFreeze } = require("../contracts");
const { LESSON_INTENT_VERSION, LESSON_PURPOSES, PLAN_PURPOSE_TO_LESSON_PURPOSE } = require("./lessonIntentConstants");
const { validateLessonIntentInput } = require("./lessonIntentValidators");
const { getLessonBlueprintCompatibilityMapping } = require("./lessonCompatibilityMapping");

function unique(values) { return [...new Set(values.filter(Boolean))]; }
function createAdaptiveLessonIntent(input) {
  const plan = validateLessonIntentInput(input);
  const lessonPurpose = PLAN_PURPOSE_TO_LESSON_PURPOSE[plan.planPurpose];
  if (!LESSON_PURPOSES.includes(lessonPurpose)) throw new Error("INVALID_LESSON_PURPOSE");
  const context = input.compatibilityContext || {};
  const contextualBlockers = [context.requiredLearnerStateResolved === false ? "REQUIRED_LEARNER_STATE_UNRESOLVED" : null, context.unsafeLegacyMapping === true ? "UNSAFE_LEGACY_MAPPING" : null, context.accessibilityClassificationUnresolved === true ? "ACCESSIBILITY_CLASSIFICATION_UNRESOLVED" : null];
  const blockingConditions = unique([...plan.blockingConditions, ...contextualBlockers]);
  const reviewReasons = unique([...plan.reviewReasons, ...contextualBlockers]);
  const nonExecutableBlockers = new Set(["PREREQUISITE_SELECTION_AMBIGUOUS", "UNSAFE_LEGACY_MAPPING", "REQUIRED_LEARNER_STATE_UNRESOLVED", "ACCESSIBILITY_CLASSIFICATION_UNRESOLVED"]);
  const requiresHumanReview = plan.requiresHumanReview || contextualBlockers.some(Boolean) || plan.planPurpose === "HUMAN_REVIEW";
  const lessonExecutionAllowed = !requiresHumanReview && plan.activitySequence.length > 0 && !blockingConditions.some((item) => nonExecutableBlockers.has(item));
  const trialScaffoldingLevel = { currentLevel: plan.scaffoldingTrial.currentLevel, trialLevel: plan.scaffoldingTrial.trialLevel, action: plan.scaffoldingTrial.action, isTrial: true, stateChangeCommitted: false };
  const practiceActivities = plan.activitySequence.filter((item) => ["MODEL", "PRACTICE", "FOCUS", "GENERALIZE", "INDEPENDENCE", "ADAPT"].includes(item.instructionalFunction));
  const responseRequired = plan.planPurpose === "HUMAN_REVIEW" ? false : true;
  const practiceIntent = { targetSkillId: plan.targetSkillId, originalTargetSkillId: plan.originalTargetSkillId, requiredResponse: responseRequired ? "MEANINGFUL_LEARNER_PERFORMANCE" : "NONE_PENDING_REVIEW", learnerResponseRequired: responseRequired, scaffoldingTrial: trialScaffoldingLevel, activityRequirements: practiceActivities, fullReteachingRequired: ["INITIAL_INSTRUCTION", "SUPPORT_RESTORE"].includes(plan.planPurpose), passiveExposureOnlyForbidden: plan.planPurpose !== "HUMAN_REVIEW" };
  const independentResponseRequired = plan.planPurpose === "RETRIEVAL_PRACTICE" || plan.activitySequence.some((item) => item.instructionalFunction === "INDEPENDENCE");
  const assessmentIntent = { targetSkillId: plan.targetSkillId, behaviorToObserve: plan.assessmentPlan.objective, meaningfulSuccessEvidence: plan.successEvidenceNeeded, difficultySignals: plan.failureEvidenceNeeded, promptLevelToCapture: plan.scaffoldingTrial.trialLevel, independentResponseRequired, completionAloneIsSuccess: false, assessmentStrategy: plan.assessmentStrategy };
  const generalizationIntent = { included: plan.generalizationPlan.included, plannedVariations: plan.generalizationPlan.plannedVariations, variationCount: plan.generalizationPlan.plannedVariations.length, holdOtherVariablesStable: plan.generalizationPlan.included, addDownstreamVariationsAllowed: false };
  const prerequisiteMode = { active: plan.planPurpose === "PREREQUISITE_REMEDIATION", selectedPrerequisiteSkillId: plan.planPurpose === "PREREQUISITE_REMEDIATION" ? plan.targetSkillId : null, originalTargetSkillId: plan.originalTargetSkillId, originalTargetBlockedForThisIntent: plan.planPurpose === "PREREQUISITE_REMEDIATION" };
  const mapping = getLessonBlueprintCompatibilityMapping();
  const compatibilityMetadata = { reportId: "lesson_blueprint_compatibility_v1", lessonBlueprintContractVersionAudited: "1.0.0", classificationCounts: Object.fromEntries(["DIRECTLY_COMPATIBLE", "ADAPTER_REQUIRED", "NO_EXISTING_EQUIVALENT", "MUST_REMAIN_UPSTREAM"].map((classification) => [classification, mapping.filter((item) => item.classification === classification).length])), lessonBrainModified: false, bridgeExecutionActive: false };
  const body = {
    contractName: "AdaptiveLessonIntent", contractVersion: LESSON_INTENT_VERSION, learnerId: plan.learnerId, learningGoalId: plan.learningGoalId, targetSkillId: plan.targetSkillId, originalTargetSkillId: plan.originalTargetSkillId, sourceAdaptiveLearningPlanId: plan.planId,
    lessonPurpose, targetOutcome: plan.targetOutcome, instructionalFunctions: [...plan.instructionalFunctions], primaryStrategy: plan.primaryStrategy, supportingStrategies: [...plan.supportingStrategies], assessmentStrategy: plan.assessmentStrategy, generalizationStrategy: plan.generalizationStrategy,
    trialScaffoldingLevel, accessibilityConstraints: plan.accessibilityConstraints, presentationConstraints: plan.presentationConstraints, practiceIntent, assessmentIntent, generalizationIntent, reinforcementIntent: plan.reinforcementPlan,
    evidenceToCollect: plan.successEvidenceNeeded, difficultySignalsToObserve: plan.failureEvidenceNeeded, acceptableExperienceModalities: [...plan.acceptableExperienceModalities], prerequisiteMode, blockingConditions, requiresHumanReview, reviewReasons, uncertainties: [...plan.uncertainties], lessonExecutionAllowed, compatibilityMetadata, createdAt: plan.createdAt,
    productionActive: false, missionCreated: false, lessonBlueprintCreated: false, sceneGenerationPerformed: false, providerCallPerformed: false, persistencePerformed: false,
  };
  return deepFreeze({ lessonIntentId: `adaptive_lesson_intent_${canonicalSha256(body).slice(0, 24)}`, ...body });
}

module.exports = { createAdaptiveLessonIntent };
