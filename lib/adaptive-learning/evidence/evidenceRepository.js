"use strict";
const { canonicalSerialize } = require("../canonicalSerialization");
const { deepFreeze } = require("../contracts");
const { GENERALIZATION_DIMENSIONS } = require("./evidenceConstants");
const { assertValidEvidenceForRepository } = require("./evidenceValidators");
const { filterEvidence } = require("./evidenceQueries");
function immutableCopy(value) { return deepFreeze(JSON.parse(JSON.stringify(value))); }
function createInMemoryEvidenceRepository(options = {}) {
  const records = new Map();
  function appendEvidence(record) { const immutable = immutableCopy(assertValidEvidenceForRepository(record)); if (records.has(immutable.evidenceId)) { const error = new Error(`EVIDENCE_ALREADY_EXISTS:${immutable.evidenceId}`); error.code = "EVIDENCE_ALREADY_EXISTS"; error.samePayload = canonicalSerialize(records.get(immutable.evidenceId)) === canonicalSerialize(immutable); throw error; } records.set(immutable.evidenceId, immutable); return immutable; }
  function all() { return [...records.values()]; }
  function getEvidenceById(id) { return records.get(id) || null; }
  function getEvidenceForLearner(learnerId) { return filterEvidence(all(), { learnerId }); }
  function getEvidenceForSkill(learnerId, skillId) { return filterEvidence(all(), { learnerId, skillId }); }
  function getEvidenceForGoal(learnerId, learningGoalId) { return filterEvidence(all(), { learnerId, learningGoalId }); }
  function getEvidenceByAttempt(attemptId) { return filterEvidence(all(), { attemptId }); }
  function getEvidenceBySession(sessionId) { return filterEvidence(all(), { sessionId }); }
  function getEvidenceByContextDimension(dimension, value = null, queryOptions = {}) { if (!GENERALIZATION_DIMENSIONS.includes(dimension)) { const error = new Error(`EVIDENCE_CONTEXT_DIMENSION_INVALID:${dimension}`); error.code = "EVIDENCE_CONTEXT_DIMENSION_INVALID"; throw error; } return filterEvidence(all(), { ...queryOptions, contextDimension: { dimension, value, isNovel: queryOptions.isNovel } }); }
  function getEvidenceTimeline(filters = {}) { return filterEvidence(all(), filters); }
  (options.initialRecords || []).forEach(appendEvidence);
  return { appendEvidence, getEvidenceById, getEvidenceForLearner, getEvidenceForSkill, getEvidenceForGoal, getEvidenceByAttempt, getEvidenceBySession, getEvidenceByContextDimension, getEvidenceTimeline, _testOnly: true };
}
module.exports = { createInMemoryEvidenceRepository };
