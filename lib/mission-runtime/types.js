"use strict";

const MISSION_RUNTIME_VERSION = "1.0.0";

const MISSION_STATES = Object.freeze({
  CREATED: "CREATED",
  QUEUED: "QUEUED",
  PIPELINE_RUNNING: "PIPELINE_RUNNING",
  PIPELINE_COMPLETE: "PIPELINE_COMPLETE",
  WAITING_FOR_PROVIDER: "WAITING_FOR_PROVIDER",
  GENERATING: "GENERATING",
  QUALITY_REVIEW: "QUALITY_REVIEW",
  APPROVED: "APPROVED",
  REJECTED: "REJECTED",
  RETRY_PENDING: "RETRY_PENDING",
  DELIVERED: "DELIVERED",
  RUNNING_LESSON: "RUNNING_LESSON",
  LESSON_COMPLETE: "LESSON_COMPLETE",
  OBSERVATIONS_RECORDED: "OBSERVATIONS_RECORDED",
  COMPLETED: "COMPLETED",
  FAILED: "FAILED",
  CANCELLED: "CANCELLED",
});

const TERMINAL_MISSION_STATES = Object.freeze([
  MISSION_STATES.COMPLETED,
  MISSION_STATES.FAILED,
  MISSION_STATES.CANCELLED,
]);

const APPROVAL_STATUS = Object.freeze({
  PENDING: "PENDING",
  AUTO_APPROVED: "AUTO_APPROVED",
  REQUIRES_REVIEW: "REQUIRES_REVIEW",
  APPROVED: "APPROVED",
  REJECTED: "REJECTED",
});

const RUNTIME_EVENT_TYPES = Object.freeze([
  "MissionCreated",
  "MissionQueued",
  "PipelineStarted",
  "PipelineCompleted",
  "ArtifactsRegistered",
  "ProviderPlanningStarted",
  "ProviderPlanningCompleted",
  "ProviderExecutionStarted",
  "ProviderExecutionCompleted",
  "ProviderExecutionFailed",
  "ProviderResultRegistered",
  "RegenerationRequested",
  "RegenerationMissionCreated",
  "RegenerationStarted",
  "RegenerationCompleted",
  "RegenerationFailed",
  "ProviderUpgradeRequested",
  "ProviderUpgradeUnavailable",
  "QualityPassed",
  "QualityFailed",
  "Approved",
  "Rejected",
  "RetryScheduled",
  "Delivered",
  "LessonStarted",
  "LessonCompleted",
  "MissionCompleted",
  "MissionFailed",
  "MissionCancelled",
]);

const ARTIFACT_CONTRACT_KEYS = Object.freeze([
  "developmentSnapshot",
  "growthPlan",
  "lessonBlueprint",
  "performanceBlueprint",
  "directionBlueprint",
  "characterPerformance",
  "renderPlan",
  "renderRequest",
  "learningEpisodeTimeline",
  "qualityReport",
  "mediaAssetRecord",
]);

const QUEUE_TYPES = Object.freeze({
  PRIMARY: "primary",
  RETRY: "retry",
});

const RETRY_REASONS = Object.freeze({
  PIPELINE_FAILURE: "pipeline_failure",
  QUALITY_REJECTION: "quality_rejection",
  PROVIDER_UNAVAILABLE: "provider_unavailable",
  TIMEOUT: "timeout",
});

module.exports = {
  MISSION_RUNTIME_VERSION,
  MISSION_STATES,
  TERMINAL_MISSION_STATES,
  APPROVAL_STATUS,
  RUNTIME_EVENT_TYPES,
  ARTIFACT_CONTRACT_KEYS,
  QUEUE_TYPES,
  RETRY_REASONS,
};
