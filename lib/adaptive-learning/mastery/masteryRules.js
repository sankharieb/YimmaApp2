"use strict";

const { isPerformance, isSuccess, isFailure, isExplicitIndependent } = require("../derivation/derivationRules");

function sortedEvidence(evidence) { return [...evidence].sort((a, b) => a.timestamp.localeCompare(b.timestamp) || a.evidenceId.localeCompare(b.evidenceId)); }
function meaningfulPerformance(evidence) { return sortedEvidence(evidence).filter(isPerformance); }
function realWorldEvidence(evidence) {
  const markers = /HOME|COMMUNITY|WORKPLACE|SCHOOL|REAL_WORLD/i;
  return meaningfulPerformance(evidence).filter((item) => markers.test(item.environment) || markers.test(item.context) || item.provenance?.sourceType === "CAREGIVER_REAL_WORLD_PERFORMANCE");
}
function classifySource(item) {
  if (item.provenance.sourceType === "IMPORTED_LEGACY_RECORD") return "IMPORTED_LEGACY_RECORD";
  if (item.provenance.mappingConfidence !== "EXACT" || item.provenance.interpretationOccurred) return "ADAPTER_APPROXIMATION";
  if (item.observer.type === "clinician") return "STRUCTURED_CLINICIAN_CONFIRMATION";
  if (item.observer.type === "educator") return "STRUCTURED_EDUCATOR_CONFIRMATION";
  if (item.observer.type === "caregiver" && item.caregiverConfirmed) return "STRUCTURED_CAREGIVER_CONFIRMATION";
  if (item.observer.type === "learner") return "LEARNER_SELF_REPORT";
  return "DIRECT_SYSTEM_OBSERVATION";
}
function sourceQualitySummary(evidence) { return sortedEvidence(evidence).map((item) => ({ evidenceId: item.evidenceId, sourceQualityClass: classifySource(item), sourceType: item.provenance.sourceType, mappingConfidence: item.provenance.mappingConfidence, factType: item.provenance.factType })); }

module.exports = { sortedEvidence, meaningfulPerformance, realWorldEvidence, sourceQualitySummary, isSuccess, isFailure, isExplicitIndependent };
