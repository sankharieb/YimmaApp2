"use strict";

const PIPELINE_STAGE_ORDER = Object.freeze([
  "development",
  "growth",
  "lesson",
  "performance",
  "experience",
  "director",
  "character",
  "render",
]);

const PIPELINE_ARTIFACT_KEYS = Object.freeze([
  "developmentSnapshot",
  "growthPlan",
  "lessonBlueprint",
  "performanceBlueprint",
  "experienceSession",
  "directionBlueprint",
  "characterPerformance",
  "renderPlan",
  "renderRequest",
  "learningEpisodeTimeline",
  "qualityReport",
  "mediaAssetRecord",
]);

const PIPELINE_TRACE_VERSION = "1.0.0";
const PIPELINE_EXPLAINABILITY_VERSION = "1.0.0";
const PIPELINE_FAILURE_REASONS = Object.freeze({
  VALIDATION_FAILED: "validation_failed",
  EXECUTION_FAILED: "execution_failed",
});

module.exports = {
  PIPELINE_STAGE_ORDER,
  PIPELINE_ARTIFACT_KEYS,
  PIPELINE_TRACE_VERSION,
  PIPELINE_EXPLAINABILITY_VERSION,
  PIPELINE_FAILURE_REASONS,
};
