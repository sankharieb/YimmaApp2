"use strict";

const crypto = require("crypto");
const {
  MISSION_STATES,
  TERMINAL_MISSION_STATES,
  APPROVAL_STATUS,
  RUNTIME_EVENT_TYPES,
  ARTIFACT_CONTRACT_KEYS,
  RETRY_REASONS,
  QUEUE_TYPES,
} = require("./types");
const {
  resolveLearnerVisualIdentityContract,
  validateLearnerVisualIdentityContract,
} = require("../learner-identity/learnerVisualIdentityContract");

function clone(value) {
  return JSON.parse(JSON.stringify(value));
}

function assert(condition, message) {
  if (!condition) {
    throw new Error(message);
  }
}

function isPlainObject(value) {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}

function assertPlainObject(value, label) {
  assert(isPlainObject(value), `${label} must be a plain object`);
}

function assertArray(value, label) {
  assert(Array.isArray(value), `${label} must be an array`);
}

function assertNonEmptyString(value, label) {
  assert(typeof value === "string" && value.trim().length > 0, `${label} must be a non-empty string`);
}

function assertIsoDateString(value, label) {
  assert(typeof value === "string" && !Number.isNaN(Date.parse(value)), `${label} must be an ISO-compatible date string`);
}

function createChecksum(value) {
  return crypto.createHash("sha256").update(JSON.stringify(value)).digest("hex");
}

function validateMissionState(state, label = "mission.status") {
  assert(Object.values(MISSION_STATES).includes(state), `${label} must be a valid mission state`);
  return state;
}

function validateApprovalStatus(status, label = "mission.qualityStatus") {
  assert(Object.values(APPROVAL_STATUS).includes(status), `${label} must be a valid approval status`);
  return status;
}

function validateMissionInput(input) {
  assertPlainObject(input, "missionInput");
  assertNonEmptyString(input.childId, "missionInput.childId");
  assertNonEmptyString(input.requestedSkill, "missionInput.requestedSkill");
  assertNonEmptyString(input.requestedBy, "missionInput.requestedBy");
  if (input.priority != null) {
    assert(Number.isInteger(input.priority), "missionInput.priority must be an integer when provided");
  }
  if (input.metadata != null) {
    assertPlainObject(input.metadata, "missionInput.metadata");
  }
  const validated = clone(input);
  validated.learnerVisualIdentity = resolveLearnerVisualIdentityContract({
    childId: validated.childId,
    learnerVisualIdentity: validated.learnerVisualIdentity,
  });
  return validated;
}

function validateMissionRecord(record) {
  assertPlainObject(record, "mission");
  assertNonEmptyString(record.missionId, "mission.missionId");
  assertNonEmptyString(record.childId, "mission.childId");
  assertNonEmptyString(record.requestedSkill, "mission.requestedSkill");
  assertNonEmptyString(record.requestedBy, "mission.requestedBy");
  validateLearnerVisualIdentityContract(record.learnerVisualIdentity, record.childId);
  validateMissionState(record.status);
  assertIsoDateString(record.createdAt, "mission.createdAt");
  assertIsoDateString(record.updatedAt, "mission.updatedAt");
  assert(record.pipelineRunId == null || typeof record.pipelineRunId === "string", "mission.pipelineRunId must be null or string");
  assertArray(record.timeline, "mission.timeline");
  assert(Number.isInteger(record.retryCount) && record.retryCount >= 0, "mission.retryCount must be a non-negative integer");
  validateApprovalStatus(record.qualityStatus || APPROVAL_STATUS.PENDING);
  assertPlainObject(record.metadata || {}, "mission.metadata");
  assertArray(record.artifacts || [], "mission.artifacts");
  return clone(record);
}

function validateQueueEntry(entry) {
  assertPlainObject(entry, "queueEntry");
  assertNonEmptyString(entry.missionId, "queueEntry.missionId");
  assert(Number.isInteger(entry.priority), "queueEntry.priority must be an integer");
  assertIsoDateString(entry.enqueuedAt, "queueEntry.enqueuedAt");
  assertIsoDateString(entry.availableAt, "queueEntry.availableAt");
  assert(Object.values(QUEUE_TYPES).includes(entry.queueType), "queueEntry.queueType must be valid");
  return clone(entry);
}

function validateRuntimeEvent(event) {
  assertPlainObject(event, "runtimeEvent");
  assertNonEmptyString(event.eventId, "runtimeEvent.eventId");
  assertNonEmptyString(event.missionId, "runtimeEvent.missionId");
  assert(RUNTIME_EVENT_TYPES.includes(event.eventType), `runtimeEvent.eventType must be one of ${RUNTIME_EVENT_TYPES.join(", ")}`);
  assertIsoDateString(event.timestamp, "runtimeEvent.timestamp");
  assertPlainObject(event.payload || {}, "runtimeEvent.payload");
  return clone(event);
}

function validateArtifactRegistration(entry) {
  assertPlainObject(entry, "artifactRegistration");
  assertNonEmptyString(entry.artifactId, "artifactRegistration.artifactId");
  assertNonEmptyString(entry.contractType, "artifactRegistration.contractType");
  assertNonEmptyString(entry.contractVersion, "artifactRegistration.contractVersion");
  assertIsoDateString(entry.createdAt, "artifactRegistration.createdAt");
  assertNonEmptyString(entry.sourceMission, "artifactRegistration.sourceMission");
  assertNonEmptyString(entry.sourcePipelineRun, "artifactRegistration.sourcePipelineRun");
  assertNonEmptyString(entry.checksum, "artifactRegistration.checksum");
  assertNonEmptyString(entry.location, "artifactRegistration.location");
  return clone(entry);
}

function validateRetryReason(reason) {
  assert(Object.values(RETRY_REASONS).includes(reason), `retry reason must be one of ${Object.values(RETRY_REASONS).join(", ")}`);
  return reason;
}

function assertMissionCanMutate(mission) {
  assert(!TERMINAL_MISSION_STATES.includes(mission.status), `Mission is already terminal: ${mission.status}`);
}

function validatePipelineArtifacts(artifacts) {
  assertPlainObject(artifacts, "pipelineArtifacts");
  for (const key of ARTIFACT_CONTRACT_KEYS) {
    assert(isPlainObject(artifacts[key]), `pipelineArtifacts.${key} must be present`);
  }
  return clone(artifacts);
}

module.exports = {
  clone,
  assert,
  isPlainObject,
  assertPlainObject,
  assertArray,
  assertNonEmptyString,
  assertIsoDateString,
  createChecksum,
  validateMissionState,
  validateApprovalStatus,
  validateMissionInput,
  validateMissionRecord,
  validateQueueEntry,
  validateRuntimeEvent,
  validateArtifactRegistration,
  validateRetryReason,
  assertMissionCanMutate,
  validatePipelineArtifacts,
};
