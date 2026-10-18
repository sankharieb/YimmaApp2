"use strict";
function chronological(records) { return records.slice().sort((a, b) => a.timestamp.localeCompare(b.timestamp) || a.evidenceId.localeCompare(b.evidenceId)); }
function filterEvidence(records, filters = {}) { return chronological(records.filter((item) => {
  if (filters.learnerId && item.learnerId !== filters.learnerId) return false;
  if (filters.skillId && item.skillId !== filters.skillId) return false;
  if (filters.learningGoalId && item.learningGoalId !== filters.learningGoalId) return false;
  if (filters.attemptId && item.attemptId !== filters.attemptId) return false;
  if (filters.sessionId && item.sessionId !== filters.sessionId) return false;
  if (filters.evidenceType && item.evidenceType !== filters.evidenceType) return false;
  if (filters.caregiverConfirmed != null && item.caregiverConfirmed !== filters.caregiverConfirmed) return false;
  if (filters.environment && item.environment !== filters.environment) return false;
  if (filters.after && item.timestamp <= filters.after) return false;
  if (filters.before && item.timestamp >= filters.before) return false;
  if (filters.contextDimension && !(item.generalizationDimensions || []).some((entry) => entry.dimension === filters.contextDimension.dimension && (filters.contextDimension.value == null || entry.value === filters.contextDimension.value) && (filters.contextDimension.isNovel == null || entry.isNovel === filters.contextDimension.isNovel))) return false;
  return true;
})); }
module.exports = { chronological, filterEvidence };
