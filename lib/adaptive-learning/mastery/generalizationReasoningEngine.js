"use strict";

const { validateLearningGoal, validateLearnerSkillState, assertValidContract } = require("../validators");
const { assertValidEvidenceForRepository } = require("../evidence/evidenceValidators");
const { canonicalSha256 } = require("../canonicalSerialization");
const { deepFreeze } = require("../contracts");
const { MASTERY_REASONING_VERSION } = require("./masteryConstants");
const { sortedEvidence, meaningfulPerformance, realWorldEvidence, sourceQualitySummary, isSuccess, isExplicitIndependent } = require("./masteryRules");
const { dimensionResults } = require("./generalizationRules");

function reject(code, detail = "") { const error = new Error(`${code}${detail ? `:${detail}` : ""}`); error.code = code; throw error; }
function add(values, value) { if (!values.includes(value)) values.push(value); }

function reasonAboutGeneralization(input) {
  if (!input?.learningGoal || !input?.learnerSkillState || !Array.isArray(input.evidence)) reject("INVALID_GENERALIZATION_REASONING_INPUT");
  if (!validateLearningGoal(input.learningGoal).valid) assertValidContract(input.learningGoal);
  if (!validateLearnerSkillState(input.learnerSkillState).valid) assertValidContract(input.learnerSkillState);
  const learnerId = input.learnerSkillState.learnerId;
  const skillId = input.learnerSkillState.skillId;
  if (input.learningGoal.learnerId !== learnerId) reject("CROSS_LEARNER_GENERALIZATION_INPUT");
  if (!input.learningGoal.targetSkillIds.includes(skillId)) reject("CROSS_SKILL_GENERALIZATION_INPUT");
  input.evidence.forEach((item) => { assertValidEvidenceForRepository(item); if (item.learnerId !== learnerId) reject("CROSS_LEARNER_EVIDENCE", item.evidenceId); if (item.skillId !== skillId) reject("CROSS_SKILL_EVIDENCE", item.evidenceId); if (item.learningGoalId !== input.learningGoal.learningGoalId) reject("CROSS_GOAL_EVIDENCE", item.evidenceId); });
  const evidence = sortedEvidence(input.evidence);
  const performance = meaningfulPerformance(evidence);
  const dimensions = dimensionResults(evidence);
  const successfulDimensions = dimensions.filter((item) => ["SUCCESSFUL", "REPEATED_SUCCESS"].includes(item.result)).map((item) => item.dimension);
  const repeatedSuccessDimensions = dimensions.filter((item) => item.result === "REPEATED_SUCCESS").map((item) => item.dimension);
  const failedDimensions = dimensions.filter((item) => ["ATTEMPTED_UNSUCCESSFUL", "ATTEMPTED_PARTIAL"].includes(item.result)).map((item) => item.dimension);
  const untestedDimensions = dimensions.filter((item) => item.result === "NOT_TESTED").map((item) => item.dimension);
  const nonTimeSuccessfulDimensions = successfulDimensions.filter((dimension) => dimension !== "time");
  const independentSuccesses = performance.filter((item) => isExplicitIndependent(item) && isSuccess(item));
  const reasons = [];
  const uncertainties = [];
  let status = "NOT_TESTED";
  if (nonTimeSuccessfulDimensions.length >= 2) { status = "GENERALIZATION_CANDIDATE"; add(reasons, "TRANSFER_MULTIPLE_DIMENSIONS"); }
  else if (successfulDimensions.length) { status = "EMERGING_TRANSFER"; add(reasons, "TRANSFER_EMERGING"); }
  else if (performance.length && independentSuccesses.length) { status = "CONTEXT_BOUND"; add(reasons, "TRANSFER_CONTEXT_BOUND"); }
  else { add(reasons, "TRANSFER_NOT_TESTED"); }
  if (failedDimensions.length) add(reasons, "TRANSFER_FAILURE_PRESENT");
  const realWorld = realWorldEvidence(evidence);
  if (realWorld.length) add(reasons, "REAL_WORLD_EVIDENCE_PRESENT");
  const realWorldRequired = input.goalMetadata?.realWorldEvidenceRequired === true || input.learningGoal.realWorldEvidenceRequired === true;
  const safetyCritical = input.goalMetadata?.safetyCritical === true || input.learningGoal.safetyCritical === true || input.learningGoal.presentationConstraints?.safetyCritical === true;
  const explicitReview = input.goalMetadata?.requiresHumanReview === true || input.learningGoal.requiresHumanReview === true;
  const sourceSummary = sourceQualitySummary(evidence);
  const uncertainSource = sourceSummary.some((item) => item.mappingConfidence !== "EXACT" || item.sourceQualityClass === "ADAPTER_APPROXIMATION");
  const requiresHumanReview = safetyCritical || explicitReview || uncertainSource || (realWorldRequired && !realWorld.length);
  let humanReviewReason = null;
  if (realWorldRequired && !realWorld.length) { add(reasons, "REAL_WORLD_EVIDENCE_REQUIRED"); uncertainties.push("Explicit goal metadata requires real-world evidence, but none is present."); humanReviewReason = "Required real-world evidence is absent."; }
  if (safetyCritical) { add(reasons, "SAFETY_CRITICAL_REVIEW"); humanReviewReason ||= "Safety-critical metadata requires human review."; }
  if (uncertainSource) { add(reasons, "UNCERTAIN_SOURCE_MAPPING"); humanReviewReason ||= "Evidence includes approximate or uncertain source mapping."; }
  if (explicitReview) humanReviewReason ||= "Explicit goal metadata requires human review.";
  if (requiresHumanReview) add(reasons, "HUMAN_REVIEW_REQUIRED");
  if (!performance.length) uncertainties.push("No meaningful performance evidence is available for transfer reasoning.");
  const createdAt = evidence.length ? evidence[evidence.length - 1].timestamp : input.learningGoal.createdAt;
  const body = { contractName: "GeneralizationRecommendation", contractVersion: MASTERY_REASONING_VERSION, learnerId, learningGoalId: input.learningGoal.learningGoalId, skillId, status, dimensionResults: dimensions, successfulDimensions, repeatedSuccessDimensions, failedDimensions, untestedDimensions, evidenceIds: evidence.map((item) => item.evidenceId), sourceQualitySummary: sourceSummary, reasonCodes: reasons, requiresHumanReview, humanReviewReason, uncertainties, rulesApplied: ["TYPED_NOVEL_DIMENSIONS_ONLY", "TIME_REPORTED_SEPARATELY_FROM_CONTEXT_BREADTH", "NO_GENERALIZATION_STATE_COMMIT"], stateChangeCommitted: false, persistencePerformed: false, productionActive: false, createdAt };
  return deepFreeze({ recommendationId: `generalization_recommendation_${canonicalSha256(body).slice(0, 24)}`, ...body });
}

module.exports = { reasonAboutGeneralization };
