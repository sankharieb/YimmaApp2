"use strict";

const { PIPELINE_STAGE_ORDER, PIPELINE_TRACE_VERSION } = require("./types");

function startPipelineTrace(runId) {
  return {
    runId,
    traceVersion: PIPELINE_TRACE_VERSION,
    startedAt: new Date().toISOString(),
    completedAt: null,
    brainExecutionOrder: [],
    executionTimes: {},
    contractVersions: {},
    validationResults: [],
    warnings: [],
    errors: [],
    success: false,
    metrics: {
      contractsProduced: 0,
      validationCount: 0,
      peakHeapUsedBytes: process.memoryUsage().heapUsed,
    },
  };
}

function beginStage(trace, stageName) {
  if (!PIPELINE_STAGE_ORDER.includes(stageName)) {
    throw new Error(`Unknown pipeline stage: ${stageName}`);
  }
  trace.brainExecutionOrder.push(stageName);
  trace.executionTimes[stageName] = {
    startedAt: Date.now(),
    completedAt: null,
    durationMs: null,
    memoryUsedBytes: process.memoryUsage().heapUsed,
  };
}

function endStage(trace, stageName, contractVersionMap = {}, artifactCount = 1) {
  const stageEntry = trace.executionTimes[stageName];
  if (!stageEntry || stageEntry.completedAt != null) {
    throw new Error(`Pipeline stage not active: ${stageName}`);
  }
  const completedAt = Date.now();
  stageEntry.completedAt = completedAt;
  stageEntry.durationMs = completedAt - stageEntry.startedAt;
  stageEntry.memoryUsedBytes = process.memoryUsage().heapUsed;
  trace.metrics.contractsProduced += artifactCount;
  trace.metrics.peakHeapUsedBytes = Math.max(
    trace.metrics.peakHeapUsedBytes,
    stageEntry.memoryUsedBytes
  );
  Object.assign(trace.contractVersions, contractVersionMap);
}

function addValidationResult(trace, result) {
  trace.validationResults.push(result);
  trace.metrics.validationCount += 1;
}

function addWarning(trace, warning) {
  trace.warnings.push(warning);
}

function addError(trace, error) {
  trace.errors.push(error);
}

function completeTrace(trace, success) {
  trace.completedAt = new Date().toISOString();
  trace.success = success;
  return trace;
}

module.exports = {
  startPipelineTrace,
  beginStage,
  endStage,
  addValidationResult,
  addWarning,
  addError,
  completeTrace,
};
