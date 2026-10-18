"use strict";

const { INSTRUCTIONAL_FUNCTIONS, TEACHING_STRATEGIES, EXPERIENCE_MODALITIES } = require("../constants");
const { validateLearningGoal, assertValidContract } = require("../validators");
const { canonicalSha256 } = require("../canonicalSerialization");
const { deepFreeze } = require("../contracts");
const { PLANNING_VERSION, PLAN_PURPOSES, NEXT_STEP_TO_PURPOSE, FAILURE_EVIDENCE_CODES } = require("./planningConstants");
const { unique, purposeFor, activitySequence, generalizationPlan, evidenceRequirements, assessmentPlan } = require("./planningRules");

function reject(code, detail = "") { const error = new Error(`${code}${detail ? `:${detail}` : ""}`); error.code = code; throw error; }
function walk(value, visit, path = "$") { if (!value || typeof value !== "object") return; Object.entries(value).forEach(([key, child]) => { const next = `${path}.${key}`; visit(key, child, next); if (child && typeof child === "object") walk(child, visit, next); }); }
function supportKey(item) { return `${item.supportId}:${item.supportType}`; }
function validateInput(input) {
  const bundle = input?.recommendationBundle;
  if (!bundle || !input.learningGoal || bundle.contractName !== "AdaptiveLearningRecommendationBundle" || typeof bundle.bundleId !== "string") reject("INVALID_PLAN_SYNTHESIS_INPUT");
  if (!validateLearningGoal(input.learningGoal).valid) assertValidContract(input.learningGoal);
  if (bundle.productionActive !== false || bundle.persistencePerformed !== false || bundle.stateMutationPerformed !== false) reject("ACTIVE_RECOMMENDATION_BUNDLE_FORBIDDEN");
  if (bundle.learnerId !== input.learningGoal.learnerId || bundle.learningGoalId !== input.learningGoal.learningGoalId) reject("CROSS_IDENTITY_PLAN_INPUT");
  if (!input.learningGoal.targetSkillIds.includes(bundle.skillId)) reject("CROSS_SKILL_PLAN_INPUT");
  if (!NEXT_STEP_TO_PURPOSE[bundle.nextStepRecommendation?.category]) reject("INVALID_NEXT_STEP_CATEGORY");
  const requiredIds = [bundle.learnerSkillStateDerivationReport?.derivationReportId, bundle.scaffoldingRecommendation?.recommendationId, bundle.teachingStrategyRecommendation?.recommendationId, bundle.masteryRecommendation?.recommendationId, bundle.generalizationRecommendation?.recommendationId];
  if (requiredIds.some((id) => typeof id !== "string" || !id)) reject("INCOMPLETE_RECOMMENDATION_TRACE");
  walk(input, (key, value, path) => {
    if (/^(provider|providerId|providerRequest|openai|apiKey|modelId|character|mascot|yimma|renderRequest|sceneId|missionId)$/i.test(key)) reject("PLAN_INPUT_CONTAMINATION", path);
    if (/^(createMissionNow|updateLearnerState|setMastery|changeDifficulty|writeEvidence|generateMedia|callProvider|scheduleLesson|createLesson)$/i.test(key) && value != null) reject("PRODUCTION_ACTION_FIELD_FORBIDDEN", path);
  });
}
function resolveTarget(bundle, selection) {
  if (bundle.nextStepRecommendation.category !== "PRACTICE_PREREQUISITE") return { targetSkillId: bundle.skillId, originalTargetSkillId: null, prerequisiteAction: "NONE" };
  const unresolved = (bundle.learnerSkillState.prerequisiteState?.suppliedStates || []).filter((item) => ["MISSING", "UNSTABLE"].includes(item.status)).map((item) => item.skillId);
  if (selection && !unresolved.includes(selection)) reject("INVALID_PREREQUISITE_SELECTION", selection);
  if (!selection && unresolved.length !== 1) reject("AMBIGUOUS_PREREQUISITE_SELECTION");
  return { targetSkillId: selection || unresolved[0], originalTargetSkillId: bundle.skillId, prerequisiteAction: "REMEDIATE_EXPLICIT_PREREQUISITE" };
}
function aggregateAccessibility(bundle, input) {
  const values = [...(bundle.accessibilityConstraintsPreserved || []), ...(input.learnerPreferences?.accessibilitySupports || []), ...(input.accessibilityConstraints?.accessibilitySupports || [])];
  const seen = new Set();
  return values.map((item) => { if (!item || typeof item.supportId !== "string" || typeof item.supportType !== "string") reject("INVALID_ACCESSIBILITY_CONSTRAINT"); return { ...item, purpose: "ACCESSIBILITY" }; }).filter((item) => { const key = supportKey(item); if (seen.has(key)) return false; seen.add(key); return true; });
}

function synthesizeAdaptiveLearningPlan(input) {
  validateInput(input);
  const bundle = input.recommendationBundle;
  const purpose = purposeFor(bundle);
  if (!PLAN_PURPOSES.includes(purpose)) reject("INVALID_PLAN_PURPOSE");
  const target = resolveTarget(bundle, input.prerequisiteSelection);
  const generalization = generalizationPlan(bundle, input.learningGoal, purpose);
  if (purpose === "GENERALIZATION_PRACTICE" && !generalization.included) reject("NO_SAFE_GENERALIZATION_DIMENSION");
  const activities = activitySequence(bundle, purpose, target.targetSkillId);
  if (activities.some((item) => !INSTRUCTIONAL_FUNCTIONS.includes(item.instructionalFunction) || item.strategy && !TEACHING_STRATEGIES.includes(item.strategy))) reject("NON_CANONICAL_ACTIVITY");
  const modalities = [...bundle.teachingStrategyRecommendation.acceptableExperienceModalities];
  if (modalities.some((item) => !EXPERIENCE_MODALITIES.includes(item))) reject("UNSUPPORTED_EXPERIENCE_MODALITY");
  const accessibility = aggregateAccessibility(bundle, input);
  const humanReview = purpose === "HUMAN_REVIEW" || bundle.humanReview.requiresHumanReview;
  const successEvidenceNeeded = evidenceRequirements(bundle, purpose, target.targetSkillId, generalization);
  const assessment = assessmentPlan(bundle, purpose, target.targetSkillId, generalization);
  const instructionalFunctions = unique(activities.map((item) => item.instructionalFunction));
  const strategy = bundle.teachingStrategyRecommendation;
  const scaffold = bundle.scaffoldingRecommendation;
  const traceability = { recommendationBundleId: bundle.bundleId, learningGoalVersion: input.learningGoal.contractVersion, learnerStateDerivationId: bundle.learnerSkillStateDerivationReport.derivationReportId, scaffoldingRecommendationId: scaffold.recommendationId, strategyRecommendationId: strategy.recommendationId, masteryRecommendationId: bundle.masteryRecommendation.recommendationId, generalizationRecommendationId: bundle.generalizationRecommendation.recommendationId };
  const presentationConstraints = { ...input.learningGoal.presentationConstraints, ...(input.domainMetadata?.presentationMaturity ? { presentationMaturity: input.domainMetadata.presentationMaturity } : {}), audienceMaturityPreserved: true, characterNeutral: true };
  const body = {
    contractName: "AdaptiveLearningPlan", contractVersion: PLANNING_VERSION, learnerId: bundle.learnerId, learningGoalId: bundle.learningGoalId, skillId: bundle.skillId, targetSkillId: target.targetSkillId, originalTargetSkillId: target.originalTargetSkillId,
    sourceRecommendationBundleId: bundle.bundleId, traceability, planPurpose: purpose, targetOutcome: `Collect meaningful evidence for ${target.targetSkillId} through ${purpose}.`, nextStepCategory: bundle.nextStepRecommendation.category,
    instructionalFunctions, primaryStrategy: purpose === "HUMAN_REVIEW" ? null : strategy.primaryStrategy, supportingStrategies: purpose === "HUMAN_REVIEW" ? [] : [...strategy.supportingStrategies], assessmentStrategy: purpose === "HUMAN_REVIEW" ? null : strategy.assessmentStrategy, generalizationStrategy: purpose === "GENERALIZATION_PRACTICE" ? strategy.generalizationStrategy || "GENERALIZATION_PROBE" : null,
    scaffoldingTrial: { currentLevel: scaffold.currentLevel, trialLevel: scaffold.recommendedLevel, action: scaffold.action, exactlyOneRecommendedStep: scaffold.action !== "FADE" && scaffold.action !== "RESTORE" || scaffold.currentLevel !== scaffold.recommendedLevel, evidenceCollectionRequired: purpose !== "HUMAN_REVIEW" },
    accessibilityConstraints: accessibility, accessibilitySupportsPreserved: bundle.accessibilityPreservationConfirmed && accessibility.length >= (bundle.accessibilityConstraintsPreserved || []).length,
    activitySequence: activities, practicePlan: { targetSkillId: target.targetSkillId, purpose, smallCycleOnly: true, passiveCompletionIsPerformance: false, scaffoldingLevel: purpose === "HUMAN_REVIEW" ? null : scaffold.recommendedLevel }, assessmentPlan: assessment, generalizationPlan: generalization, reinforcementPlan: { included: purpose !== "HUMAN_REVIEW", purpose: purpose === "MAINTENANCE_PRACTICE" ? "confirm maintained capability" : "reinforce observed effort and useful performance", masteryClaimForbidden: true },
    acceptableExperienceModalities: modalities, successEvidenceNeeded, failureEvidenceNeeded: purpose === "HUMAN_REVIEW" ? [] : FAILURE_EVIDENCE_CODES.map((code) => ({ signal: code, interpretation: "OBSERVED_SIGNAL_NOT_DIAGNOSIS" })),
    exitConditions: purpose === "HUMAN_REVIEW" ? ["Human review resolves the blocking condition before executable planning."] : ["Required performance evidence is captured.", "No automatic mastery or generalization state is committed."], reviewConditions: unique([...(bundle.humanReview.reviewReasons || []), ...bundle.blockingConditions, "Unexpected difficulty or accessibility conflict requires review."]), prerequisiteAction: target.prerequisiteAction, blockingConditions: [...bundle.blockingConditions], requiresHumanReview: humanReview, reviewReasons: [...bundle.humanReview.reviewReasons], uncertainties: [...bundle.uncertainties],
    estimatedComplexity: bundle.learnerSkillState.cognitiveComplexityDemonstrated, presentationConstraints, createdAt: bundle.createdAt,
    productionActive: false, missionCreated: false, lessonCreated: false, mediaGenerated: false, persistencePerformed: false,
  };
  return deepFreeze({ planId: `adaptive_learning_plan_${canonicalSha256(body).slice(0, 24)}`, ...body });
}

module.exports = { synthesizeAdaptiveLearningPlan };
