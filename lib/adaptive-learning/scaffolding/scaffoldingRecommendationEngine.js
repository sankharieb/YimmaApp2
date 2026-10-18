"use strict";

const { SCAFFOLDING_LEVELS, GENERALIZATION_DIMENSIONS } = require("../constants");
const { assertValidContract, validateLearnerSkillState, validateScaffoldingState } = require("../validators");
const { assertValidEvidenceForRepository } = require("../evidence/evidenceValidators");
const { canonicalSha256 } = require("../canonicalSerialization");
const { deepFreeze } = require("../contracts");
const { SCAFFOLDING_RECOMMENDATION_VERSION, RECOMMENDATION_MODE } = require("./scaffoldingConstants");
const { adjacentLevel, meaningfulEvidence, recentFailureCount, recentSuccessCount, regulationOverloadObserved, contextScope, protectedAccessibilitySupports } = require("./scaffoldingRules");

function reject(code, detail = "") { const error = new Error(`${code}${detail ? `:${detail}` : ""}`); error.code = code; throw error; }
function add(reasons, code) { if (!reasons.includes(code)) reasons.push(code); }

function recommendScaffolding(input) {
  if (!input || !input.learnerSkillState || !input.currentScaffoldingState || !input.derivationReport || !Array.isArray(input.recentEvidence)) reject("INVALID_SCAFFOLDING_RECOMMENDATION_INPUT");
  if (!validateLearnerSkillState(input.learnerSkillState).valid) assertValidContract(input.learnerSkillState);
  if (!validateScaffoldingState(input.currentScaffoldingState).valid) assertValidContract(input.currentScaffoldingState);
  const { learnerSkillState, currentScaffoldingState, derivationReport } = input;
  const learnerId = learnerSkillState.learnerId;
  const skillId = learnerSkillState.skillId;
  if (currentScaffoldingState.learnerId !== learnerId || derivationReport.learnerId !== learnerId) reject("CROSS_LEARNER_SCAFFOLDING_INPUT");
  if (currentScaffoldingState.skillId !== skillId || derivationReport.skillId !== skillId) reject("CROSS_SKILL_SCAFFOLDING_INPUT");
  input.recentEvidence.forEach((item) => { assertValidEvidenceForRepository(item); if (item.learnerId !== learnerId) reject("CROSS_LEARNER_EVIDENCE", item.evidenceId); if (item.skillId !== skillId) reject("CROSS_SKILL_EVIDENCE", item.evidenceId); });
  if (!SCAFFOLDING_LEVELS.includes(currentScaffoldingState.currentLevel)) reject("INVALID_CURRENT_SCAFFOLDING_LEVEL");

  const evidence = [...input.recentEvidence].sort((a, b) => a.timestamp.localeCompare(b.timestamp) || a.evidenceId.localeCompare(b.evidenceId));
  const performance = meaningfulEvidence(evidence);
  const failures = recentFailureCount(evidence);
  const successes = recentSuccessCount(evidence);
  const regulationOverload = regulationOverloadObserved(evidence);
  const currentLevel = currentScaffoldingState.currentLevel;
  const scope = contextScope(currentScaffoldingState, input.context);
  if (scope.type === "INVALID") reject("UNTYPED_SCAFFOLDING_CONTEXT");
  const protectedSupports = protectedAccessibilitySupports(input.learnerPreferences, input.supportConstraints);
  const reasons = [];
  const rulesApplied = ["RECOMMEND_NEXT_TRIAL_ONLY", "NEVER_MUTATE_SCAFFOLDING_STATE", "ONE_ORDERED_SUPPORT_STEP_BY_DEFAULT"];
  const uncertainties = [];
  const prerequisiteStatus = derivationReport.prerequisiteStatus || learnerSkillState.prerequisiteState?.status || "UNKNOWN";
  const safetyCritical = input.learningGoal?.safetyCritical === true || input.learningGoal?.presentationConstraints?.safetyCritical === true;
  const physicalAssistanceHistory = input.supportConstraints?.physicalAssistanceHistory === true;
  const explicitHumanReview = input.learningGoal?.requiresHumanReview === true || input.strategyMetadata?.requiresHumanReview === true;
  const uncertainSource = (derivationReport.sourceQualitySummary || []).some((item) => item.mappingConfidence !== "EXACT" || item.sourceQualityClass === "ADAPTER_APPROXIMATION");
  let requiresHumanReview = Boolean(explicitHumanReview || safetyCritical || physicalAssistanceHistory || uncertainSource);
  let humanReviewReason = null;
  if (explicitHumanReview) { add(reasons, "EXPLICIT_HUMAN_REVIEW_REQUIRED"); humanReviewReason = "Explicit learning-goal or strategy metadata requires review."; }
  if (uncertainSource) { add(reasons, "UNCERTAIN_SOURCE_MAPPING"); humanReviewReason ||= "Evidence includes uncertain or approximate source mapping."; }
  if (physicalAssistanceHistory) { add(reasons, "PHYSICAL_ASSISTANCE_HISTORY"); humanReviewReason ||= "Physical-assistance history requires review before reducing task support."; }
  if (protectedSupports.length) add(reasons, "ACCESSIBILITY_SUPPORT_PROTECTED");
  if (scope.type !== "GLOBAL") add(reasons, "CONTEXT_SPECIFIC_SUPPORT");
  if (derivationReport.generalizationSummary?.generalizationEvidenceSignal?.startsWith("LIMITED")) add(reasons, "GENERALIZATION_LIMITED");

  let action = "HOLD";
  let recommendedLevel = currentLevel;
  if (!performance.length) {
    action = "INSUFFICIENT_EVIDENCE";
    add(reasons, "EVIDENCE_INSUFFICIENT");
    uncertainties.push("Need at least one meaningful performance attempt at the current scaffolding level.");
  } else if (regulationOverload) {
    action = "PAUSE_ADVANCEMENT";
    add(reasons, "REGULATION_OVERLOAD");
    requiresHumanReview = true;
    humanReviewReason ||= "Recent explicit regulation signals indicate overload; keep task support unchanged and review conditions.";
  } else if (prerequisiteStatus === "MISSING") {
    action = "PAUSE_ADVANCEMENT";
    add(reasons, "PREREQUISITE_MISSING");
    requiresHumanReview = true;
    humanReviewReason ||= "A required prerequisite is explicitly missing.";
  } else if (derivationReport.regressionSignal === "PRESENT" || derivationReport.promptDependence?.promptTrend === "WORSENING" || failures >= 2) {
    if (derivationReport.regressionSignal === "PRESENT") add(reasons, "REGRESSION_PRESENT");
    if (derivationReport.promptDependence?.promptTrend === "WORSENING") add(reasons, "PROMPT_DEPENDENCE_INCREASING");
    if (failures >= 2) add(reasons, "REPEATED_FAILURE");
    if (currentLevel === "FULL_MODEL") {
      action = "PAUSE_ADVANCEMENT";
      add(reasons, "CURRENT_LEVEL_MAXIMUM_SUPPORT");
      requiresHumanReview = true;
      humanReviewReason ||= "Difficulty persists at the maximum canonical support level; review strategy and prerequisites.";
    } else {
      action = "RESTORE";
      recommendedLevel = adjacentLevel(currentLevel, -1);
    }
  } else if (prerequisiteStatus === "UNSTABLE") {
    action = "HOLD";
    add(reasons, "PREREQUISITE_UNSTABLE");
  } else if (currentLevel === "INDEPENDENT") {
    action = "HOLD";
    add(reasons, "CURRENT_LEVEL_INDEPENDENT");
    if (["EMERGING_RETENTION", "RETAINED"].includes(derivationReport.retentionSignal)) add(reasons, "RETENTION_OBSERVED");
  } else if (derivationReport.consistency === "INCONSISTENT") {
    action = "HOLD";
    add(reasons, "INCONSISTENT_PERFORMANCE");
  } else if (currentLevel === "MINIMAL_PROMPT" && derivationReport.independence?.independenceSignal === "SINGLE_SUCCESS") {
    action = "HOLD";
    add(reasons, "EXPLICIT_INDEPENDENT_SUCCESS");
    add(reasons, "SUCCESS_WITH_LIMITED_EVIDENCE");
    uncertainties.push("One independent success does not establish stable independence.");
  } else {
    const adequate = ["MODERATE", "STRONG"].includes(derivationReport.evidenceSufficiency);
    const consistent = ["EMERGING_CONSISTENCY", "CONSISTENT"].includes(derivationReport.consistency);
    const improving = derivationReport.promptDependence?.promptTrend === "IMPROVING";
    const retainedIndependentTrial = currentLevel === "MINIMAL_PROMPT" && derivationReport.independence?.independenceSignal === "REPEATED_SUCCESS" && ["EMERGING_RETENTION", "RETAINED"].includes(derivationReport.retentionSignal);
    if (adequate && consistent && (improving || retainedIndependentTrial) && successes > 0) {
      if (safetyCritical || physicalAssistanceHistory) {
        action = "HOLD";
        if (safetyCritical) add(reasons, "SAFETY_CRITICAL_HUMAN_REVIEW");
        requiresHumanReview = true;
        humanReviewReason ||= "Safety-critical metadata requires human review before lowering task support.";
      } else {
        action = "FADE";
        recommendedLevel = adjacentLevel(currentLevel, 1);
        if (improving) add(reasons, "IMPROVING_PROMPT_TREND");
        if (retainedIndependentTrial) add(reasons, "RETENTION_OBSERVED");
        add(reasons, derivationReport.consistency === "CONSISTENT" ? "CONSISTENT_SUCCESS" : "SUCCESS_WITH_LIMITED_EVIDENCE");
      }
    } else if (successes > 0) {
      action = "HOLD";
      add(reasons, "SUCCESS_WITH_LIMITED_EVIDENCE");
      if (derivationReport.generalizationSummary?.generalizationEvidenceSignal?.startsWith("LIMITED")) add(reasons, "GENERALIZATION_LIMITED");
    } else {
      action = "INSUFFICIENT_EVIDENCE";
      add(reasons, "EVIDENCE_INSUFFICIENT");
      uncertainties.push("No successful performance pattern supports a trial-level change.");
    }
  }
  if (derivationReport.independence?.independenceSignal === "REPEATED_SUCCESS") add(reasons, "REPEATED_INDEPENDENT_SUCCESS");
  add(reasons, "NEXT_TRIAL_ONLY");
  const evidenceIds = evidence.map((item) => item.evidenceId);
  const createdAt = evidence.length ? evidence[evidence.length - 1].timestamp : currentScaffoldingState.lastChangedAt;
  const confidenceClass = derivationReport.evidenceSufficiency || "NONE";
  const body = { contractName: "ScaffoldingRecommendation", contractVersion: SCAFFOLDING_RECOMMENDATION_VERSION, learnerId, skillId, currentLevel, recommendedLevel, recommendedTrialLevel: recommendedLevel, action, recommendationMode: RECOMMENDATION_MODE, contextScope: scope, reasonCodes: reasons, evidenceIds, derivationReportId: derivationReport.derivationReportId, confidenceClass, accessibilitySupportsPreserved: protectedSupports, blockedByPrerequisite: prerequisiteStatus === "MISSING", requiresHumanReview, humanReviewReason, rulesApplied, uncertainties, stateChangeCommitted: false, persistencePerformed: false, productionActive: false, createdAt };
  return deepFreeze({ recommendationId: `scaffolding_recommendation_${canonicalSha256(body).slice(0, 24)}`, ...body });
}

module.exports = { recommendScaffolding };
