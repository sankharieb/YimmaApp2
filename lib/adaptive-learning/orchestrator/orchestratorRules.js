"use strict";

const { NEXT_STEP_CATEGORIES } = require("./orchestratorConstants");

function unique(values) { return [...new Set(values.filter(Boolean))]; }
function supportKey(item) { return typeof item === "string" ? item : `${item?.supportId || "unknown"}:${item?.supportType || "unknown"}`; }
function aggregateAccessibility(input, scaffolding, strategy) {
  const sources = [input.learnerPreferences?.accessibilitySupports, input.accessibilityConstraints?.accessibilitySupports, scaffolding.accessibilitySupportsPreserved, strategy.accessibilityConstraintsPreserved];
  const seen = new Set();
  return sources.flatMap((items) => Array.isArray(items) ? items : []).filter((item) => { const key = supportKey(item); if (seen.has(key)) return false; seen.add(key); return true; });
}

function candidate(category, precedence, reason) { return { category, precedence, reason }; }
function synthesizeNextStep(input) {
  const { derivationReport: derivation, scaffoldingRecommendation: scaffold, teachingStrategyRecommendation: strategy, masteryRecommendation: mastery, generalizationRecommendation: generalization, learningGoal, goalMetadata = {} } = input;
  const candidates = [];
  const safety = goalMetadata.safetyCritical === true || learningGoal.safetyCritical === true || learningGoal.presentationConstraints?.safetyCritical === true;
  const explicitReview = goalMetadata.requiresHumanReview === true || learningGoal.requiresHumanReview === true;
  const declaredAccessibility = [input.learnerPreferences?.accessibilitySupports, input.accessibilityConstraints?.accessibilitySupports].flatMap((items) => Array.isArray(items) ? items : []);
  const accessibilityUnresolved = declaredAccessibility.some((item) => !item || typeof item.supportId !== "string" || typeof item.supportType !== "string");
  const prerequisiteMissing = derivation.prerequisiteStatus === "MISSING" || strategy.blockedByPrerequisite;
  const regression = mastery.status === "REGRESSION_REVIEW_REQUIRED" || scaffold.action === "RESTORE";
  const insufficient = ["NONE", "LOW"].includes(derivation.evidenceSufficiency) || mastery.status === "NOT_EVALUABLE";
  const retained = ["EMERGING_RETENTION", "RETAINED"].includes(derivation.retentionSignal);
  const contextTransferDimensions = generalization.successfulDimensions.filter((dimension) => dimension !== "time");
  const otherReview = mastery.requiresHumanReview || generalization.requiresHumanReview || scaffold.requiresHumanReview || strategy.requiresHumanReview;

  if (safety || explicitReview || accessibilityUnresolved) candidates.push(candidate("HUMAN_REVIEW_REQUIRED", 10, safety ? "SAFETY_REVIEW_REQUIRED" : accessibilityUnresolved ? "ACCESSIBILITY_CLASSIFICATION_UNRESOLVED" : "EXPLICIT_HUMAN_REVIEW_REQUIRED"));
  if (prerequisiteMissing) candidates.push(candidate("PRACTICE_PREREQUISITE", 20, "MISSING_PREREQUISITE"));
  if (regression) candidates.push(candidate("RESTORE_SUPPORT", 30, "REGRESSION_OR_RESTORE_SUPPORT"));
  if (insufficient) candidates.push(candidate("ASSESS_FOR_MORE_EVIDENCE", 40, "INSUFFICIENT_EVIDENCE"));
  if (otherReview && !prerequisiteMissing && !regression) candidates.push(candidate("HUMAN_REVIEW_REQUIRED", 45, "AGGREGATED_REVIEW_REQUIREMENT"));
  if (scaffold.action === "FADE") candidates.push(candidate("TRY_REDUCED_SUPPORT", 60, "SCAFFOLDING_FADE"));
  if (["INDEPENDENT", "MASTERED_CANDIDATE"].includes(input.learnerSkillState.acquisitionState) && !retained) candidates.push(candidate("RETRIEVAL_PRACTICE", 70, "RETENTION_NOT_ESTABLISHED"));
  if (["MASTERY_CANDIDATE", "INDEPENDENT_CANDIDATE"].includes(mastery.status) && contextTransferDimensions.length < 2) candidates.push(candidate("GENERALIZATION_PRACTICE", 80, "CONTEXT_BREADTH_LIMITED"));
  if (mastery.status === "MAINTENANCE_CANDIDATE" || (mastery.status === "MASTERY_CANDIDATE" && generalization.status === "GENERALIZATION_CANDIDATE")) candidates.push(candidate("MAINTENANCE_PRACTICE", 90, "STRONG_CAPABILITY_MAINTENANCE"));
  if (strategy.status === "RECOMMENDATION_READY") candidates.push(candidate("PRACTICE_TARGET_SKILL", 95, "TEACHING_STRATEGY_READY"));
  if (!candidates.length) candidates.push(candidate("CONTINUE_CURRENT_TEACHING", 55, "NO_HIGHER_PRECEDENCE_CHANGE"));
  candidates.sort((a, b) => a.precedence - b.precedence || NEXT_STEP_CATEGORIES.indexOf(a.category) - NEXT_STEP_CATEGORIES.indexOf(b.category));
  const winner = candidates[0];
  return { category: winner.category, advisoryOnly: true, winningReason: winner.reason, precedence: winner.precedence, suppressedAlternatives: unique(candidates.slice(1).map((item) => item.category)).map((category) => ({ category, suppressedBy: winner.category })), rulesApplied: ["SAFETY_FIRST_EXPLICIT_PRECEDENCE", "NO_ENGINE_OVERRIDE", "ADVISORY_ONLY_NO_ACTION"] };
}

module.exports = { unique, aggregateAccessibility, synthesizeNextStep };
