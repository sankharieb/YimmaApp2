"use strict";

const { validateLearningGoal, validateLearnerSkillState, validateScaffoldingState, assertValidContract } = require("../validators");
const { assertValidEvidenceForRepository } = require("../evidence/evidenceValidators");
const { deriveLearnerSkillState } = require("../derivation/learnerSkillStateDeriver");
const { recommendScaffolding } = require("../scaffolding/scaffoldingRecommendationEngine");
const { recommendTeachingStrategy } = require("../strategy/strategyRecommendationEngine");
const { reasonAboutGeneralization } = require("../mastery/generalizationReasoningEngine");
const { reasonAboutMastery } = require("../mastery/masteryReasoningEngine");
const { canonicalSha256 } = require("../canonicalSerialization");
const { deepFreeze } = require("../contracts");
const { ORCHESTRATOR_VERSION, EXECUTION_ORDER } = require("./orchestratorConstants");
const { unique, aggregateAccessibility, synthesizeNextStep } = require("./orchestratorRules");

function reject(code, detail = "") { const error = new Error(`${code}${detail ? `:${detail}` : ""}`); error.code = code; throw error; }
function walk(value, visit, path = "$") { if (!value || typeof value !== "object") return; Object.entries(value).forEach(([key, child]) => { const next = `${path}.${key}`; visit(key, child, next); if (child && typeof child === "object") walk(child, visit, next); }); }
function validateBoundaryInput(input) {
  if (!input?.learningGoal || typeof input.learnerId !== "string" || !input.learnerId || typeof input.skillId !== "string" || !input.skillId || !Array.isArray(input.evidence) || !input.currentScaffoldingState) reject("INVALID_ORCHESTRATOR_INPUT");
  walk(input, (key, value, path) => {
    if (/^(provider|providerId|providerRequest|openai|apiKey|character|mascot|yimma)$/i.test(key)) reject("ORCHESTRATOR_INPUT_CONTAMINATION", path);
    if (/^(createMissionNow|updateLearnerState|setMastery|changeDifficulty|writeEvidence|generateMedia|callProvider|scheduleLesson)$/i.test(key) && value != null) reject("PRODUCTION_ACTION_FIELD_FORBIDDEN", path);
  });
  if (!validateLearningGoal(input.learningGoal).valid) assertValidContract(input.learningGoal);
  if (!validateScaffoldingState(input.currentScaffoldingState).valid) assertValidContract(input.currentScaffoldingState);
  if (input.priorLearnerSkillState && !validateLearnerSkillState(input.priorLearnerSkillState).valid) assertValidContract(input.priorLearnerSkillState);
  if (input.learningGoal.learnerId !== input.learnerId || input.currentScaffoldingState.learnerId !== input.learnerId || input.priorLearnerSkillState && input.priorLearnerSkillState.learnerId !== input.learnerId) reject("CROSS_LEARNER_ORCHESTRATOR_INPUT");
  if (!input.learningGoal.targetSkillIds.includes(input.skillId) || input.currentScaffoldingState.skillId !== input.skillId || input.priorLearnerSkillState && input.priorLearnerSkillState.skillId !== input.skillId) reject("CROSS_SKILL_ORCHESTRATOR_INPUT");
  if (input.prerequisiteStates && (!Array.isArray(input.prerequisiteStates) || input.prerequisiteStates.some((item) => !item || typeof item.skillId !== "string" || !["SATISFIED", "UNSTABLE", "MISSING", "UNKNOWN"].includes(item.status)))) reject("INVALID_PREREQUISITE_STATE");
}

function canonicalEvidence(input) {
  const ids = new Set();
  const validated = input.evidence.map((item) => {
    assertValidEvidenceForRepository(item);
    if (item.learnerId !== input.learnerId) reject("CROSS_LEARNER_EVIDENCE", item.evidenceId);
    if (item.skillId !== input.skillId) reject("CROSS_SKILL_EVIDENCE", item.evidenceId);
    if (item.learningGoalId !== input.learningGoal.learningGoalId) reject("CROSS_GOAL_EVIDENCE", item.evidenceId);
    if (ids.has(item.evidenceId)) reject("DUPLICATE_EVIDENCE_ID", item.evidenceId);
    ids.add(item.evidenceId);
    const legacyMapping = /legacy/i.test(`${item.provenance.sourceType}:${item.provenance.adapterName}:${item.provenance.sourceId}`);
    if (legacyMapping && (item.provenance.mappingConfidence !== "EXACT" || item.provenance.interpretationOccurred)) reject("UNSAFE_LEGACY_MAPPING", item.evidenceId);
    return item;
  });
  return validated.sort((a, b) => a.timestamp.localeCompare(b.timestamp) || a.evidenceId.localeCompare(b.evidenceId));
}

function orchestrateAdaptiveLearning(input) {
  validateBoundaryInput(input);
  const evidence = canonicalEvidence(input);
  const inputEvidenceIds = evidence.map((item) => item.evidenceId);
  const derived = deriveLearnerSkillState({ learnerId: input.learnerId, skillId: input.skillId, evidence, priorState: input.priorLearnerSkillState, prerequisiteStates: input.prerequisiteStates, currentScaffoldingState: input.currentScaffoldingState });
  const scaffoldingRecommendation = recommendScaffolding({ learnerSkillState: derived.candidateState, currentScaffoldingState: input.currentScaffoldingState, derivationReport: derived.derivationReport, recentEvidence: evidence, learningGoal: input.learningGoal, learnerPreferences: input.learnerPreferences, supportConstraints: input.accessibilityConstraints, context: input.context });
  const teachingStrategyRecommendation = recommendTeachingStrategy({ learningGoal: input.learningGoal, learnerSkillState: derived.candidateState, derivationReport: derived.derivationReport, scaffoldingRecommendation, recentEvidence: evidence, priorStrategyPlan: input.priorTeachingStrategyPlan, priorStrategyOutcome: input.priorStrategyOutcome, learnerPreferences: input.learnerPreferences, accessibilityConstraints: input.accessibilityConstraints, domainMetadata: input.domainMetadata });
  const generalizationRecommendation = reasonAboutGeneralization({ learningGoal: input.learningGoal, learnerSkillState: derived.candidateState, evidence, goalMetadata: input.goalMetadata });
  const masteryRecommendation = reasonAboutMastery({ learningGoal: input.learningGoal, learnerSkillState: derived.candidateState, derivationReport: derived.derivationReport, scaffoldingRecommendation, strategyRecommendation: teachingStrategyRecommendation, generalizationRecommendation, evidence, prerequisiteStates: input.prerequisiteStates, goalMetadata: input.goalMetadata });
  const nextStepRecommendation = synthesizeNextStep({ ...input, learnerSkillState: derived.candidateState, derivationReport: derived.derivationReport, scaffoldingRecommendation, teachingStrategyRecommendation, masteryRecommendation, generalizationRecommendation });

  const allReasons = [scaffoldingRecommendation, teachingStrategyRecommendation, masteryRecommendation, generalizationRecommendation].filter((item) => item.requiresHumanReview);
  const declaredAccessibility = [input.learnerPreferences?.accessibilitySupports, input.accessibilityConstraints?.accessibilitySupports].flatMap((items) => Array.isArray(items) ? items : []);
  const accessibilityClassificationUnresolved = declaredAccessibility.some((item) => !item || typeof item.supportId !== "string" || typeof item.supportType !== "string");
  const reviewReasons = unique([...allReasons.flatMap((item) => [item.humanReviewReason, ...(item.reasonCodes || []).filter((code) => /REVIEW|PREREQUISITE|REGRESSION|REAL_WORLD|UNCERTAIN|CONFLICT/.test(code))]), accessibilityClassificationUnresolved ? "ACCESSIBILITY_CLASSIFICATION_UNRESOLVED" : null]);
  const blockingConditions = unique([
    derived.derivationReport.prerequisiteStatus === "MISSING" ? "MISSING_PREREQUISITE" : null,
    ["NONE", "LOW"].includes(derived.derivationReport.evidenceSufficiency) ? "INSUFFICIENT_EVIDENCE" : null,
    masteryRecommendation.reasonCodes.includes("SAFETY_CRITICAL_REVIEW") ? "SAFETY_REVIEW_REQUIRED" : null,
    masteryRecommendation.status === "REGRESSION_REVIEW_REQUIRED" ? "REGRESSION_REVIEW_REQUIRED" : null,
    masteryRecommendation.reasonCodes.includes("CONFLICTING_EVIDENCE") ? "CONFLICTING_EVIDENCE" : null,
    masteryRecommendation.reasonCodes.includes("REAL_WORLD_EVIDENCE_REQUIRED") ? "REAL_WORLD_EVIDENCE_REQUIRED" : null,
    accessibilityClassificationUnresolved ? "ACCESSIBILITY_CLASSIFICATION_UNRESOLVED" : null,
  ]);
  const accessibilityConstraintsPreserved = aggregateAccessibility(input, scaffoldingRecommendation, teachingStrategyRecommendation);
  const uncertainties = unique([...(derived.derivationReport.explanations || []).flatMap((item) => item.uncertainties || []), ...(scaffoldingRecommendation.uncertainties || []), ...(teachingStrategyRecommendation.uncertainties || []), ...(masteryRecommendation.uncertainties || []), ...(generalizationRecommendation.uncertainties || [])]);
  const executionTrace = [
    { order: 1, engine: "VALIDATION", inputIds: [input.learningGoal.learningGoalId, input.currentScaffoldingState.scaffoldingStateId], outputId: "VALID", rulesApplied: ["FAIL_CLOSED_INPUT_VALIDATION"], blockedAlternatives: [] },
    { order: 2, engine: "CANONICAL_EVIDENCE_FILTER", inputIds: inputEvidenceIds, outputId: `canonical_evidence_${canonicalSha256(inputEvidenceIds).slice(0, 24)}`, rulesApplied: ["CANONICAL_EVIDENCE_ONLY", "CROSS_IDENTITY_REJECTED"], blockedAlternatives: [] },
    { order: 3, engine: "LEARNER_SKILL_STATE_DERIVATION", inputIds: inputEvidenceIds, outputId: derived.derivationReport.derivationReportId, rulesApplied: unique(derived.derivationReport.explanations.flatMap((item) => item.rulesApplied)), blockedAlternatives: [] },
    { order: 4, engine: "SCAFFOLDING_RECOMMENDATION", inputIds: [derived.derivationReport.derivationReportId], outputId: scaffoldingRecommendation.recommendationId, rulesApplied: scaffoldingRecommendation.rulesApplied, blockedAlternatives: [] },
    { order: 5, engine: "TEACHING_STRATEGY_RECOMMENDATION", inputIds: [derived.derivationReport.derivationReportId, scaffoldingRecommendation.recommendationId], outputId: teachingStrategyRecommendation.recommendationId, rulesApplied: teachingStrategyRecommendation.rulesApplied, blockedAlternatives: [] },
    { order: 6, engine: "GENERALIZATION_REASONING", inputIds: inputEvidenceIds, outputId: generalizationRecommendation.recommendationId, rulesApplied: generalizationRecommendation.rulesApplied, blockedAlternatives: [] },
    { order: 7, engine: "MASTERY_REASONING", inputIds: [derived.derivationReport.derivationReportId, scaffoldingRecommendation.recommendationId, teachingStrategyRecommendation.recommendationId, generalizationRecommendation.recommendationId], outputId: masteryRecommendation.recommendationId, rulesApplied: masteryRecommendation.rulesApplied, blockedAlternatives: [] },
    { order: 8, engine: "NEXT_STEP_SYNTHESIS", inputIds: [scaffoldingRecommendation.recommendationId, teachingStrategyRecommendation.recommendationId, masteryRecommendation.recommendationId, generalizationRecommendation.recommendationId], outputId: nextStepRecommendation.category, rulesApplied: nextStepRecommendation.rulesApplied, blockedAlternatives: nextStepRecommendation.suppressedAlternatives },
  ];
  const createdAt = evidence.length ? evidence[evidence.length - 1].timestamp : input.learningGoal.createdAt;
  const body = { contractName: "AdaptiveLearningRecommendationBundle", contractVersion: ORCHESTRATOR_VERSION, learnerId: input.learnerId, learningGoalId: input.learningGoal.learningGoalId, skillId: input.skillId, inputEvidenceIds, learnerSkillState: derived.candidateState, learnerSkillStateDerivationReport: derived.derivationReport, scaffoldingRecommendation, teachingStrategyRecommendation, masteryRecommendation, generalizationRecommendation, nextStepRecommendation, blockingConditions, humanReview: { requiresHumanReview: allReasons.length > 0 || accessibilityClassificationUnresolved, reviewReasons }, accessibilityConstraintsPreserved, accessibilityPreservationConfirmed: !accessibilityClassificationUnresolved, uncertainties, executionOrder: EXECUTION_ORDER, executionTrace, createdAt, productionActive: false, persistencePerformed: false, stateMutationPerformed: false };
  return deepFreeze({ bundleId: `adaptive_learning_bundle_${canonicalSha256(body).slice(0, 24)}`, ...body });
}

module.exports = { orchestrateAdaptiveLearning };
