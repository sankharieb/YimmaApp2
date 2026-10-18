"use strict";

const { validateLearningGoal, validateLearnerSkillState, assertValidContract } = require("../validators");
const { assertValidEvidenceForRepository } = require("../evidence/evidenceValidators");
const { canonicalSha256 } = require("../canonicalSerialization");
const { deepFreeze } = require("../contracts");
const { MASTERY_REASONING_VERSION } = require("./masteryConstants");
const { sortedEvidence, meaningfulPerformance, realWorldEvidence, sourceQualitySummary, isSuccess, isFailure, isExplicitIndependent } = require("./masteryRules");
const { reasonAboutGeneralization } = require("./generalizationReasoningEngine");

function reject(code, detail = "") { const error = new Error(`${code}${detail ? `:${detail}` : ""}`); error.code = code; throw error; }
function add(values, value) { if (!values.includes(value)) values.push(value); }

function reasonAboutMastery(input) {
  if (!input?.learningGoal || !input?.learnerSkillState || !input?.derivationReport || !input?.scaffoldingRecommendation || !input?.strategyRecommendation || !Array.isArray(input.evidence)) reject("INVALID_MASTERY_REASONING_INPUT");
  if (!validateLearningGoal(input.learningGoal).valid) assertValidContract(input.learningGoal);
  if (!validateLearnerSkillState(input.learnerSkillState).valid) assertValidContract(input.learnerSkillState);
  const { learningGoal, learnerSkillState, derivationReport, scaffoldingRecommendation, strategyRecommendation } = input;
  const learnerId = learnerSkillState.learnerId;
  const skillId = learnerSkillState.skillId;
  if (learningGoal.learnerId !== learnerId || derivationReport.learnerId !== learnerId || scaffoldingRecommendation.learnerId !== learnerId || strategyRecommendation.learnerId !== learnerId) reject("CROSS_LEARNER_MASTERY_INPUT");
  if (!learningGoal.targetSkillIds.includes(skillId) || derivationReport.skillId !== skillId || scaffoldingRecommendation.skillId !== skillId || strategyRecommendation.skillId !== skillId) reject("CROSS_SKILL_MASTERY_INPUT");
  if (scaffoldingRecommendation.productionActive !== false || scaffoldingRecommendation.persistencePerformed !== false || strategyRecommendation.productionActive !== false || strategyRecommendation.persistencePerformed !== false) reject("ACTIVE_UPSTREAM_RECOMMENDATION_FORBIDDEN");
  const evidence = sortedEvidence(input.evidence);
  evidence.forEach((item) => { assertValidEvidenceForRepository(item); if (item.learnerId !== learnerId) reject("CROSS_LEARNER_EVIDENCE", item.evidenceId); if (item.skillId !== skillId) reject("CROSS_SKILL_EVIDENCE", item.evidenceId); if (item.learningGoalId !== learningGoal.learningGoalId) reject("CROSS_GOAL_EVIDENCE", item.evidenceId); });
  const prerequisiteStates = input.prerequisiteStates || learnerSkillState.prerequisiteState?.suppliedStates || [];
  if (!Array.isArray(prerequisiteStates) || prerequisiteStates.some((item) => !item || typeof item.skillId !== "string" || !["SATISFIED", "UNSTABLE", "MISSING", "UNKNOWN"].includes(item.status))) reject("INVALID_PREREQUISITE_STATE");

  const performance = meaningfulPerformance(evidence);
  const exposure = evidence.filter((item) => ["EXPOSURE", "SESSION_COMPLETION"].includes(item.evidenceType));
  const successes = performance.filter(isSuccess);
  const failures = performance.filter(isFailure);
  const independentSuccesses = performance.filter((item) => isSuccess(item) && isExplicitIndependent(item));
  const independentFailures = performance.filter((item) => isFailure(item) && isExplicitIndependent(item));
  const supportedSuccesses = successes.filter((item) => !isExplicitIndependent(item));
  const generalization = input.generalizationRecommendation || reasonAboutGeneralization({ learningGoal, learnerSkillState, evidence, goalMetadata: input.goalMetadata });
  if (generalization.productionActive !== false || generalization.persistencePerformed !== false) reject("ACTIVE_GENERALIZATION_RECOMMENDATION_FORBIDDEN");

  const consistency = derivationReport.consistency || "INSUFFICIENT_EVIDENCE";
  const retention = derivationReport.retentionSignal || "NOT_TESTED";
  const sufficiency = derivationReport.evidenceSufficiency || "NONE";
  let prerequisiteIntegrity = derivationReport.prerequisiteStatus || learnerSkillState.prerequisiteState?.status || "UNKNOWN";
  if (prerequisiteStates.some((item) => item.status === "MISSING")) prerequisiteIntegrity = "MISSING";
  else if (prerequisiteStates.some((item) => item.status === "UNSTABLE")) prerequisiteIntegrity = "UNSTABLE";
  else if (prerequisiteStates.length && prerequisiteStates.every((item) => item.status === "SATISFIED")) prerequisiteIntegrity = "SATISFIED";
  const regression = derivationReport.regressionSignal === "PRESENT" || learnerSkillState.regressionState === "SIGNAL_PRESENT";
  const maintenance = derivationReport.maintenanceSignal === "OBSERVED" || learnerSkillState.maintenanceState === "OBSERVED";
  const reasons = [];
  const missingRequirements = [];
  const uncertainties = [];
  let status = "NOT_READY";

  if (!performance.length) { status = "NOT_EVALUABLE"; add(reasons, "NO_MEANINGFUL_PERFORMANCE"); if (exposure.length) add(reasons, "EXPOSURE_ONLY"); missingRequirements.push("Meaningful performance evidence is required."); }
  else if (regression) { status = "REGRESSION_REVIEW_REQUIRED"; add(reasons, "REGRESSION_PRESENT"); }
  else if (maintenance) { status = "MAINTENANCE_CANDIDATE"; add(reasons, "MAINTENANCE_OBSERVED"); }
  else if (independentSuccesses.length >= 3 && consistency === "CONSISTENT" && retention === "RETAINED" && ["MODERATE", "STRONG"].includes(sufficiency)) { status = "MASTERY_CANDIDATE"; add(reasons, "CONSISTENT_SUCCESS"); add(reasons, "EXPLICIT_INDEPENDENCE"); add(reasons, "RETENTION_OBSERVED"); }
  else if (independentSuccesses.length >= 2) { status = "INDEPENDENT_CANDIDATE"; add(reasons, "EXPLICIT_INDEPENDENCE"); if (retention === "NOT_TESTED" || retention === "INSUFFICIENT_INTERVAL") { add(reasons, "RETENTION_NOT_TESTED"); missingRequirements.push("Retained performance across a typed time interval is not established."); } }
  else if (independentSuccesses.length === 1) { status = "EMERGING"; add(reasons, "SINGLE_INDEPENDENT_SUCCESS"); missingRequirements.push("Repeated independent success is required."); }
  else if (supportedSuccesses.length >= 2 && ["EMERGING_CONSISTENCY", "CONSISTENT"].includes(consistency)) { status = "CONSISTENT_WITH_SUPPORT"; add(reasons, "CONSISTENT_WITH_SUPPORT"); missingRequirements.push("Explicit repeated independent performance is required."); }
  else { status = successes.length ? "EMERGING" : "NOT_READY"; add(reasons, "INSUFFICIENT_EVIDENCE"); missingRequirements.push("Converging successful performance evidence is required."); }

  if (prerequisiteIntegrity === "MISSING" || prerequisiteIntegrity === "UNSTABLE") {
    add(reasons, prerequisiteIntegrity === "MISSING" ? "PREREQUISITE_MISSING" : "PREREQUISITE_UNSTABLE");
    missingRequirements.push(`Prerequisite integrity is ${prerequisiteIntegrity.toLowerCase()}.`);
    if (["MASTERY_CANDIDATE", "INDEPENDENT_CANDIDATE"].includes(status)) status = "MASTERY_CANDIDATE_BLOCKED_BY_PREREQUISITE_INTEGRITY";
  }
  if (generalization.status === "NOT_TESTED") add(reasons, "TRANSFER_NOT_TESTED");
  else if (generalization.status === "CONTEXT_BOUND") add(reasons, "TRANSFER_CONTEXT_BOUND");
  else if (generalization.status === "EMERGING_TRANSFER") add(reasons, "TRANSFER_EMERGING");
  else if (generalization.status === "GENERALIZATION_CANDIDATE") add(reasons, "TRANSFER_MULTIPLE_DIMENSIONS");
  const realWorld = realWorldEvidence(evidence);
  if (realWorld.length) add(reasons, "REAL_WORLD_EVIDENCE_PRESENT");
  const realWorldRequired = input.goalMetadata?.realWorldEvidenceRequired === true || learningGoal.realWorldEvidenceRequired === true;
  if (realWorldRequired && !realWorld.length) { add(reasons, "REAL_WORLD_EVIDENCE_REQUIRED"); missingRequirements.push("Explicitly required real-world evidence is absent."); if (status === "MASTERY_CANDIDATE") status = "INDEPENDENT_CANDIDATE"; }
  const retentionRequired = input.goalMetadata?.retentionRequiredForMastery === true || learningGoal.retentionRequiredForMastery === true;
  if (retentionRequired && retention !== "RETAINED") { add(reasons, "RETENTION_NOT_TESTED"); if (!missingRequirements.some((item) => item.startsWith("Retained performance"))) missingRequirements.push("Retained performance is required by goal metadata."); if (status === "MASTERY_CANDIDATE") status = "INDEPENDENT_CANDIDATE"; }
  const generalizationRequired = input.goalMetadata?.generalizationRequiredForMastery === true || learningGoal.generalizationRequiredForMastery === true;
  if (generalizationRequired && generalization.status !== "GENERALIZATION_CANDIDATE") { missingRequirements.push("Typed multi-dimension transfer is required by goal metadata."); if (status === "MASTERY_CANDIDATE") status = "INDEPENDENT_CANDIDATE"; }

  const sourceSummary = sourceQualitySummary(evidence);
  const uncertainSource = sourceSummary.some((item) => item.mappingConfidence !== "EXACT" || item.sourceQualityClass === "ADAPTER_APPROXIMATION");
  const safetyCritical = input.goalMetadata?.safetyCritical === true || learningGoal.safetyCritical === true || learningGoal.presentationConstraints?.safetyCritical === true;
  const explicitReview = input.goalMetadata?.requiresHumanReview === true || learningGoal.requiresHumanReview === true;
  const conflicting = failures.length > 0 && successes.length > 0;
  const requiresHumanReview = safetyCritical || explicitReview || uncertainSource || regression || prerequisiteIntegrity === "MISSING" || prerequisiteIntegrity === "UNSTABLE" || (realWorldRequired && !realWorld.length) || conflicting;
  if (safetyCritical) add(reasons, "SAFETY_CRITICAL_REVIEW");
  if (uncertainSource) { add(reasons, "UNCERTAIN_SOURCE_MAPPING"); uncertainties.push("Evidence includes approximate or uncertain source mapping."); }
  if (conflicting) { add(reasons, "CONFLICTING_EVIDENCE"); uncertainties.push("Successful and unsuccessful performance evidence both remain in the evidence set."); }
  if (requiresHumanReview) add(reasons, "HUMAN_REVIEW_REQUIRED");
  if (!["MODERATE", "STRONG"].includes(sufficiency)) { add(reasons, "INSUFFICIENT_EVIDENCE"); if (!missingRequirements.some((item) => item.includes("Converging"))) missingRequirements.push("Evidence sufficiency must be moderate or strong."); }
  if (retention === "RETAINED") add(reasons, "RETENTION_OBSERVED");

  const createdAt = evidence.length ? evidence[evidence.length - 1].timestamp : learningGoal.createdAt;
  const body = {
    contractName: "MasteryRecommendation", contractVersion: MASTERY_REASONING_VERSION, learnerId, learningGoalId: learningGoal.learningGoalId, skillId, status,
    acquisitionSummary: { state: learnerSkillState.acquisitionState, evidenceIds: performance.map((item) => item.evidenceId) },
    consistencySummary: { state: consistency, successCount: successes.length, failureCount: failures.length },
    independenceSummary: { state: derivationReport.independence?.independenceSignal || "NOT_OBSERVED", independentSuccessCount: independentSuccesses.length, independentFailureCount: independentFailures.length },
    retentionSummary: { state: retention, timeDimensionResult: generalization.dimensionResults.find((item) => item.dimension === "time")?.result || "NOT_TESTED" },
    prerequisiteIntegrity: { status: prerequisiteIntegrity, suppliedStates: prerequisiteStates.map((item) => ({ skillId: item.skillId, status: item.status })) },
    evidenceSufficiency: sufficiency,
    regressionSummary: { state: regression ? "PRESENT" : "NOT_OBSERVED", historyPreserved: true },
    maintenanceSummary: { state: maintenance ? "OBSERVED" : "NOT_OBSERVED" },
    contextBreadthSummary: { status: generalization.status, successfulDimensions: generalization.successfulDimensions, failedDimensions: generalization.failedDimensions, generalizationRecommendationId: generalization.recommendationId },
    evidenceIds: evidence.map((item) => item.evidenceId), evidenceExcluded: exposure.map((item) => ({ evidenceId: item.evidenceId, reason: "NOT_MEANINGFUL_PERFORMANCE" })), sourceQualitySummary: sourceSummary,
    reasonCodes: reasons, missingRequirements: [...new Set(missingRequirements)], requiresHumanReview, humanReviewReason: requiresHumanReview ? "One or more explicit review boundaries require human judgment before any state change." : null, uncertainties,
    rulesApplied: ["EXPOSURE_AND_COMPLETION_NEVER_ESTABLISH_MASTERY", "EXPLICIT_INDEPENDENCE_REQUIRED", "RETENTION_SEPARATE_FROM_GENERALIZATION", "NO_MASTERY_STATE_COMMIT"],
    stateChangeCommitted: false, persistencePerformed: false, productionActive: false, createdAt,
  };
  return deepFreeze({ recommendationId: `mastery_recommendation_${canonicalSha256(body).slice(0, 24)}`, ...body });
}

module.exports = { reasonAboutMastery };
