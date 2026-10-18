"use strict";

const { createLearnerSkillState, deepFreeze } = require("../contracts");
const { canonicalSha256 } = require("../canonicalSerialization");
const { SCAFFOLDING_LEVELS, GENERALIZATION_DIMENSIONS } = require("../constants");
const { assertValidEvidenceForRepository } = require("../evidence/evidenceValidators");
const { DERIVATION_VERSION } = require("./derivationConstants");
const { promptRank, isSuccess, isFailure, isPerformance, isExplicitIndependent, typedNovelDimensions } = require("./derivationRules");

function reject(code, evidenceId) { const error = new Error(`${code}:${evidenceId || "unknown"}`); error.code = code; throw error; }
function sortedUnique(values) { return [...new Set(values.filter(Boolean))].sort(); }
function reason(dimension, derivedValue, used, rules, excluded = [], uncertainties = []) { return { dimension, derivedValue, evidenceIdsUsed: sortedUnique(used), rulesApplied: rules, evidenceExcluded: sortedUnique(excluded), uncertainties }; }
function classifySource(item) {
  if (item.provenance.sourceType === "IMPORTED_LEGACY_RECORD") return "IMPORTED_LEGACY_RECORD";
  if (item.provenance.mappingConfidence !== "EXACT" || item.provenance.interpretationOccurred) return "ADAPTER_APPROXIMATION";
  if (item.observer.type === "caregiver" && item.caregiverConfirmed) return "STRUCTURED_CAREGIVER_CONFIRMATION";
  if (item.observer.type === "educator") return "STRUCTURED_EDUCATOR_CONFIRMATION";
  if (item.observer.type === "learner") return "LEARNER_SELF_REPORT";
  return "DIRECT_SYSTEM_OBSERVATION";
}

function deriveLearnerSkillState(input) {
  if (!input || typeof input.learnerId !== "string" || !input.learnerId || typeof input.skillId !== "string" || !input.skillId || !Array.isArray(input.evidence)) reject("INVALID_DERIVATION_INPUT");
  input.evidence.forEach((item) => { assertValidEvidenceForRepository(item); if (item.learnerId !== input.learnerId) reject("CROSS_LEARNER_EVIDENCE", item.evidenceId); if (item.skillId !== input.skillId) reject("CROSS_SKILL_EVIDENCE", item.evidenceId); });
  const evidence = [...input.evidence].sort((a, b) => a.timestamp.localeCompare(b.timestamp) || a.evidenceId.localeCompare(b.evidenceId));
  const exposure = evidence.filter((item) => ["EXPOSURE", "SESSION_COMPLETION"].includes(item.evidenceType));
  const performance = evidence.filter(isPerformance);
  const successful = performance.filter(isSuccess);
  const failed = performance.filter(isFailure);
  const prompted = performance.filter((item) => SCAFFOLDING_LEVELS.includes(item.promptLevel));
  const independent = performance.filter(isExplicitIndependent);
  const independentSuccesses = independent.filter(isSuccess);
  const independentFailures = independent.filter(isFailure);
  const excludedFromPerformance = exposure.map((item) => item.evidenceId);

  let sufficiency = "NONE";
  if (performance.length === 1) sufficiency = "LOW";
  else if (performance.length > 1 && performance.length <= 3) sufficiency = "MODERATE";
  else if (performance.length >= 4) sufficiency = "STRONG";
  let consistency = "INSUFFICIENT_EVIDENCE";
  if (performance.length >= 3 && failed.length === 0 && successful.length === performance.length) consistency = "CONSISTENT";
  else if (performance.length >= 2 && successful.length >= 2 && successful.length > failed.length) consistency = "EMERGING_CONSISTENCY";
  else if (performance.length >= 2) consistency = "INCONSISTENT";

  const promptValues = prompted.map((item) => item.promptLevel);
  const bestObservedPromptLevel = promptValues.length ? [...promptValues].sort((a, b) => promptRank(b) - promptRank(a))[0] : null;
  const mostRecentPromptLevel = prompted.length ? prompted[prompted.length - 1].promptLevel : null;
  let promptTrend = "INSUFFICIENT_EVIDENCE";
  if (prompted.length >= 2) { const delta = promptRank(prompted[prompted.length - 1].promptLevel) - promptRank(prompted[0].promptLevel); promptTrend = delta > 0 ? "IMPROVING" : delta < 0 ? "WORSENING" : "STABLE"; }
  let currentPromptPattern = "NO_PERFORMANCE_EVIDENCE";
  if (performance.length && !prompted.length) currentPromptPattern = "PROMPT_NOT_RECORDED";
  else if (prompted.length && prompted.every((item) => item.promptLevel === "INDEPENDENT")) currentPromptPattern = "INDEPENDENT_OBSERVED";
  else if (prompted.length && prompted.every((item) => item.promptLevel !== "INDEPENDENT")) currentPromptPattern = "PROMPT_DEPENDENT";
  else if (prompted.length) currentPromptPattern = "MIXED_SUPPORT";
  const promptDependenceSignal = !performance.length ? "NO_PERFORMANCE_EVIDENCE" : !prompted.length ? "UNKNOWN" : mostRecentPromptLevel === "INDEPENDENT" ? "NONE_OBSERVED" : ["MINIMAL_PROMPT", "VERBAL_PROMPT"].includes(mostRecentPromptLevel) ? "LOW_TO_MODERATE" : "HIGH";

  let independenceSignal = "NOT_OBSERVED";
  if (independentFailures.length) independenceSignal = independentSuccesses.length ? "CONTRADICTED" : "FAILURE_OBSERVED";
  else if (independentSuccesses.length >= 2) independenceSignal = "REPEATED_SUCCESS";
  else if (independentSuccesses.length === 1) independenceSignal = "SINGLE_SUCCESS";
  const independentSessions = new Set(independentSuccesses.map((item) => item.sessionId));
  const timedIndependent = independentSuccesses.filter((item) => typedNovelDimensions(item).some((entry) => entry.dimension === "time"));
  let retentionSignal = "NOT_TESTED";
  if (independentSuccesses.length >= 2 && independentSessions.size < 2) retentionSignal = "INSUFFICIENT_INTERVAL";
  else if (independentSuccesses.length >= 2 && timedIndependent.length >= 1) retentionSignal = independentSuccesses.length >= 3 && timedIndependent.length >= 2 ? "RETAINED" : "EMERGING_RETENTION";
  else if (independentSuccesses.length >= 2) retentionSignal = "INSUFFICIENT_INTERVAL";

  const prerequisites = Array.isArray(input.prerequisiteStates) ? input.prerequisiteStates : [];
  if (prerequisites.some((item) => !item || typeof item.skillId !== "string" || !["SATISFIED", "UNSTABLE", "MISSING", "UNKNOWN"].includes(item.status))) reject("INVALID_PREREQUISITE_STATE");
  let prerequisiteStatus = "UNKNOWN";
  if (prerequisites.some((item) => item.status === "MISSING")) prerequisiteStatus = "MISSING";
  else if (prerequisites.some((item) => item.status === "UNSTABLE")) prerequisiteStatus = "UNSTABLE";
  else if (prerequisites.length && prerequisites.every((item) => item.status === "SATISFIED")) prerequisiteStatus = "SATISFIED";

  const dimensionEvidence = new Map(GENERALIZATION_DIMENSIONS.map((dimension) => [dimension, []]));
  performance.forEach((item) => typedNovelDimensions(item).forEach((entry) => dimensionEvidence.get(entry.dimension).push(item)));
  const testedDimensions = GENERALIZATION_DIMENSIONS.filter((dimension) => dimensionEvidence.get(dimension).length);
  const successfulDimensions = testedDimensions.filter((dimension) => dimensionEvidence.get(dimension).some(isSuccess));
  const failedDimensions = testedDimensions.filter((dimension) => dimensionEvidence.get(dimension).some(isFailure));
  const untestedDimensions = GENERALIZATION_DIMENSIONS.filter((dimension) => !testedDimensions.includes(dimension));
  let generalizationEvidenceSignal = "NOT_TESTED";
  const generalizationEvidenceIds = sortedUnique(testedDimensions.flatMap((dimension) => dimensionEvidence.get(dimension).map((item) => item.evidenceId)));
  if (successfulDimensions.length && failedDimensions.length) generalizationEvidenceSignal = "MIXED_TYPED_TRANSFER";
  else if (successfulDimensions.length) generalizationEvidenceSignal = generalizationEvidenceIds.length === 1 ? "LIMITED_SUCCESSFUL_TYPED_TRANSFER" : "SUCCESSFUL_TYPED_TRANSFER";
  else if (failedDimensions.length) generalizationEvidenceSignal = "FAILED_TYPED_TRANSFER";
  else if (testedDimensions.length) generalizationEvidenceSignal = "LIMITED_TYPED_EVIDENCE";

  const explicitRegression = performance.filter((item) => item.evidenceType === "REGRESSION_SIGNAL");
  const priorStrong = performance.find((item) => isExplicitIndependent(item) && isSuccess(item));
  const laterWeak = priorStrong ? performance.filter((item) => item.timestamp > priorStrong.timestamp).filter((item) => (promptRank(item.promptLevel) >= 0 && promptRank(item.promptLevel) < promptRank("INDEPENDENT")) || isFailure(item)) : [];
  const regressionPresent = explicitRegression.length > 0 || laterWeak.length >= 2;
  const maintenanceEvidence = performance.filter((item) => item.evidenceType === "MAINTENANCE_SIGNAL" && isSuccess(item));
  const maintenanceWithPrior = maintenanceEvidence.filter((item) => independentSuccesses.some((prior) => prior.timestamp < item.timestamp));
  const maintenanceSignal = maintenanceWithPrior.length ? "OBSERVED" : maintenanceEvidence.length ? "INSUFFICIENT_PRIOR_CAPABILITY" : "NOT_OBSERVED";

  let acquisitionState = "UNKNOWN";
  if (!performance.length && exposure.length) acquisitionState = "INTRODUCED";
  else if (regressionPresent) acquisitionState = "REGRESSION_SIGNAL";
  else if (maintenanceWithPrior.length) acquisitionState = "MAINTENANCE";
  else if (independentSuccesses.length >= 3 && consistency === "CONSISTENT" && successfulDimensions.length && retentionSignal === "RETAINED") acquisitionState = "MASTERED_CANDIDATE";
  else if (independentSuccesses.length >= 2) acquisitionState = "INDEPENDENT";
  else if (successful.length >= 3) acquisitionState = "FUNCTIONAL_WITH_SUPPORT";
  else if (successful.length >= 2 || independentSuccesses.length === 1 || (performance.length >= 3 && successful.length)) acquisitionState = "DEVELOPING";
  else if (performance.length && successful.length) acquisitionState = "EMERGING";
  const recommendedScaffoldingDirection = regressionPresent || promptTrend === "WORSENING" ? "RESTORE" : promptTrend === "IMPROVING" ? "FADE" : performance.length >= 2 ? "HOLD" : "INSUFFICIENT_EVIDENCE";
  const masteryCandidateSignal = !performance.length ? "NOT_EVALUATED_NO_PERFORMANCE" : acquisitionState === "MASTERED_CANDIDATE" ? "STRONG_CANDIDATE_REQUIRES_LATER_MASTERY_ENGINE" : independentSuccesses.length ? "EMERGING_CANDIDATE" : "NOT_READY";
  const confidenceBySufficiency = { NONE: 0, LOW: 0.25, MODERATE: 0.5, STRONG: 0.75 };
  const lastPracticedAt = performance.length ? performance[performance.length - 1].timestamp : exposure.length ? exposure[exposure.length - 1].timestamp : null;
  const assessment = performance.filter((item) => item.evidenceType === "ASSESSMENT_RESULT");
  const candidateState = createLearnerSkillState({ learnerId: input.learnerId, skillId: input.skillId, acquisitionState, cognitiveComplexityDemonstrated: input.priorState?.cognitiveComplexityDemonstrated || "RECOGNITION", readinessState: masteryCandidateSignal, prerequisiteState: { status: prerequisiteStatus, suppliedStates: prerequisites.map((item) => ({ skillId: item.skillId, status: item.status })) }, scaffoldingStateId: input.currentScaffoldingState?.scaffoldingStateId || "inactive_scaffolding_not_persisted", evidenceIds: evidence.map((item) => item.evidenceId), masteryStateId: "mastery_state_not_created", generalizationStateId: "generalization_state_not_created", regressionState: regressionPresent ? "SIGNAL_PRESENT" : "NO_SIGNAL", maintenanceState: maintenanceSignal, confidence: confidenceBySufficiency[sufficiency], confidenceProvenance: `ARCHITECTURAL_EVIDENCE_SUFFICIENCY_${sufficiency}_NOT_CLINICAL_CONFIDENCE`, lastPracticedAt, lastAssessedAt: assessment.length ? assessment[assessment.length - 1].timestamp : null, lastIndependentSuccessAt: independentSuccesses.length ? independentSuccesses[independentSuccesses.length - 1].timestamp : null, version: Number.isInteger(input.priorState?.version) ? input.priorState.version + 1 : 1 });

  const explanations = [
    reason("acquisitionState", acquisitionState, performance.length ? performance.map((item) => item.evidenceId) : exposure.map((item) => item.evidenceId), ["EXPOSURE_CAPS_AT_INTRODUCED", "PERFORMANCE_REQUIRED_FOR_ACQUISITION"], excludedFromPerformance),
    reason("promptDependence", promptDependenceSignal, prompted.map((item) => item.evidenceId), ["ONLY_CANONICAL_PROMPT_LEVELS", "MISSING_PROMPT_NEVER_MEANS_INDEPENDENT"]),
    reason("consistency", consistency, performance.map((item) => item.evidenceId), ["CATEGORICAL_ATTEMPT_PATTERN_NO_PERCENTAGE"]),
    reason("independenceSignal", independenceSignal, independent.map((item) => item.evidenceId), ["EXPLICIT_INDEPENDENT_PERFORMANCE_REQUIRED"], excludedFromPerformance),
    reason("retentionSignal", retentionSignal, independentSuccesses.map((item) => item.evidenceId), ["DISTINCT_SESSION_AND_TYPED_TIME_EVIDENCE_REQUIRED"], [], retentionSignal === "INSUFFICIENT_INTERVAL" ? ["No typed meaningful time separation"] : []),
    reason("prerequisiteStatus", prerequisiteStatus, [], ["EXPLICIT_PREREQUISITES_ONLY"], [], prerequisites.length ? [] : ["No prerequisite states supplied"]),
    reason("generalizationEvidenceSignal", generalizationEvidenceSignal, generalizationEvidenceIds, ["TYPED_NOVEL_DIMENSIONS_ONLY"]),
    reason("regressionSignal", regressionPresent ? "PRESENT" : "NOT_OBSERVED", [...explicitRegression, ...laterWeak].map((item) => item.evidenceId), ["PRIOR_STRONG_THEN_REPEATED_WEAKER_OR_EXPLICIT_SIGNAL"]),
    reason("maintenanceSignal", maintenanceSignal, maintenanceEvidence.map((item) => item.evidenceId), ["MAINTENANCE_SIGNAL_REQUIRES_PRIOR_INDEPENDENT_SUCCESS"]),
    reason("evidenceSufficiency", sufficiency, performance.map((item) => item.evidenceId), ["ARCHITECTURAL_COUNT_BANDS_NOT_CLINICAL_CONFIDENCE"], excludedFromPerformance),
  ];
  const sourceQualitySummary = evidence.map((item) => ({ evidenceId: item.evidenceId, sourceQualityClass: classifySource(item), sourceType: item.provenance.sourceType, mappingConfidence: item.provenance.mappingConfidence, factType: item.provenance.factType, observerType: item.observer.type }));
  const errorPatternSummary = performance.filter((item) => isFailure(item) || item.errorDetails.observedSignals.length).map((item) => ({ evidenceId: item.evidenceId, response: item.response, observedSignals: [...item.errorDetails.observedSignals], interpretationStatus: item.errorDetails.interpretationStatus }));
  const reportBody = { contractName: "LearnerSkillStateDerivationReport", contractVersion: DERIVATION_VERSION, productionActive: false, persistencePerformed: false, learnerId: input.learnerId, skillId: input.skillId, inputEvidenceIds: evidence.map((item) => item.evidenceId), acquisitionState, promptDependence: { currentPromptPattern, bestObservedPromptLevel, mostRecentPromptLevel, promptTrend, promptDependenceSignal }, consistency, independence: { independentSuccessCount: independentSuccesses.length, independentFailureCount: independentFailures.length, mostRecentIndependentSuccess: independentSuccesses.length ? independentSuccesses[independentSuccesses.length - 1].timestamp : null, independenceSignal }, retentionSignal, prerequisiteStatus, currentScaffoldingStateSnapshot: input.currentScaffoldingState ? { scaffoldingStateId: input.currentScaffoldingState.scaffoldingStateId || null, currentLevel: input.currentScaffoldingState.currentLevel || null } : null, generalizationSummary: { testedDimensions, successfulDimensions, failedDimensions, untestedDimensions, generalizationEvidenceSignal }, regressionSignal: regressionPresent ? "PRESENT" : "NOT_OBSERVED", maintenanceSignal, evidenceSufficiency: sufficiency, sourceQualitySummary, errorPatternSummary, recommendedScaffoldingDirection, masteryCandidateSignal, explanations };
  const derivationReport = deepFreeze({ ...reportBody, derivationReportId: `derivation_${canonicalSha256(reportBody).slice(0, 24)}` });
  return deepFreeze({ candidateState, derivationReport });
}

module.exports = { deriveLearnerSkillState };
