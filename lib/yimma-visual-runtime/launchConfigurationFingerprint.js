"use strict";

const crypto = require("crypto");

function stableValue(value) {
  if (Array.isArray(value)) return value.map(stableValue);
  if (value && typeof value === "object") {
    return Object.keys(value).sort().reduce((result, key) => {
      result[key] = stableValue(value[key]);
      return result;
    }, {});
  }
  return value;
}

function stableJson(value) {
  return JSON.stringify(stableValue(value));
}

function createEnvironmentFingerprint(environment = {}) {
  const keys = Object.keys(environment).sort();
  const normalized = keys.reduce((result, key) => {
    result[key] = crypto.createHash("sha256").update(String(environment[key])).digest("hex");
    return result;
  }, {});
  return { keys, valueHashes: normalized, digest: crypto.createHash("sha256").update(stableJson(normalized)).digest("hex") };
}

function createLaunchConfigurationFingerprint(configuration) {
  const fingerprint = {
    entrypoint: configuration.entrypoint,
    parentRuntime: configuration.parentRuntime,
    pythonExecutable: configuration.pythonExecutable,
    pythonVersion: configuration.pythonVersion,
    workingDirectory: configuration.workingDirectory,
    environmentFingerprint: createEnvironmentFingerprint(configuration.environment || {}),
    modelPackagePath: configuration.modelPackagePath,
    modelRevision: configuration.modelRevision,
    pipelineClass: configuration.pipelineClass,
    loaderConfiguration: configuration.loaderConfiguration,
    deviceConfiguration: configuration.deviceConfiguration,
    compileConfiguration: configuration.compileConfiguration,
    launchMethod: configuration.launchMethod,
    subprocessConfiguration: configuration.subprocessConfiguration,
    runtimeVersions: configuration.runtimeVersions,
  };
  return {
    ...fingerprint,
    fingerprintId: crypto.createHash("sha256").update(stableJson(fingerprint)).digest("hex"),
  };
}

function configurationDiff(original, successful, fields) {
  return fields.map((field) => {
    const originalValue = original[field];
    const successfulValue = successful[field];
    return {
      field,
      originalValue,
      successfulValue,
      differenceConfirmed: stableJson(originalValue) !== stableJson(successfulValue),
      potentiallyCausal: false,
      evidence: [],
    };
  });
}

function classifyBoundaryResult(result) {
  if (result.permissionError && result.permissionError.code === "EPERM") {
    return result.pythonStarted ? "SUBPROCESS_PERMISSION_EPERM" : "SPAWN_EPERM";
  }
  if (!result.pythonStarted) return "PYTHON_NOT_STARTED";
  if (!result.openvinoImported) return "PYTHON_STARTED_OPENVINO_NOT_REACHED";
  if (!result.gpuVisible) return "OPENVINO_STARTED_GPU_NOT_VISIBLE";
  if (!result.pipelineCompiled) return "PIPELINE_WORK_INCOMPLETE";
  return "COMPILE_ONLY_COMPLETED";
}

function classifyLaunchConclusion({ originalReproduced, causalDelta }) {
  if (causalDelta) return "ORIGINAL_LAUNCH_FAILURE_ROOT_CAUSE_IDENTIFIED";
  if (!originalReproduced) return "ORIGINAL_LAUNCH_FAILURE_NOT_REPRODUCED";
  return "ORIGINAL_LAUNCH_FAILURE_REPRODUCED_BUT_UNRESOLVED";
}

function validateEvidenceIndex(index, pathExists) {
  if (!index || !Array.isArray(index.evidence) || index.evidence.length === 0) {
    return { valid: false, errors: ["EVIDENCE_INDEX_EMPTY"] };
  }
  const ids = index.evidence.map((entry) => entry.id);
  const duplicateIds = ids.filter((id, indexPosition) => ids.indexOf(id) !== indexPosition);
  const missingPaths = index.evidence.filter((entry) => !entry.path || !pathExists(entry.path)).map((entry) => entry.id);
  return { valid: duplicateIds.length === 0 && missingPaths.length === 0, errors: [...duplicateIds.map((id) => `DUPLICATE_EVIDENCE_ID:${id}`), ...missingPaths.map((id) => `EVIDENCE_PATH_MISSING:${id}`)] };
}

function createControlledDeltaResult({ baselineFingerprint, changedField, originalValue, testValue, outcome, pipelineConstructed, pipelineCompiled, processExit, lastCheckpoint }) {
  return { baselineFingerprint, changedField, originalValue, testValue, outcome, pipelineConstructed, pipelineCompiled, processExit, lastCheckpoint };
}

function classifySemanticEquivalence(differences) {
  const semanticFields = new Set(["loaderConfiguration", "compileConfiguration", "pipelineClass", "deviceConfiguration"]);
  return differences.some((entry) => entry.differenceConfirmed && semanticFields.has(entry.field)) ? "SEMANTICALLY_DIFFERENT" : "SEMANTICALLY_EQUIVALENT";
}

function createHistoricalFailureDisposition({ finalStatus, source }) {
  return {
    historicalStatus: finalStatus === "ORIGINAL_LAUNCH_FAILURE_NOT_REPRODUCED" ? "STALE_NON_REPRODUCIBLE_FAILURE_EVIDENCE" : "HISTORICAL_FAILURE_REQUIRES_FURTHER_ANALYSIS",
    source,
    architectureChanged: false,
    modelChanged: false,
    packageChanged: false,
    runtimeChanged: false,
  };
}

module.exports = {
  stableJson,
  createEnvironmentFingerprint,
  createLaunchConfigurationFingerprint,
  configurationDiff,
  classifyBoundaryResult,
  classifyLaunchConclusion,
  validateEvidenceIndex,
  createControlledDeltaResult,
  classifySemanticEquivalence,
  createHistoricalFailureDisposition,
};
