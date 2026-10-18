"use strict";

const { CONTROL_STATUS, hash } = require("./structuredControlTranslation");

const MEMORY_ADMISSION = Object.freeze({
  ACCEPTABLE: "CONTROL_LOAD_MEMORY_HEADROOM_ACCEPTABLE",
  TIGHT: "CONTROL_LOAD_MEMORY_HEADROOM_TIGHT",
  INSUFFICIENT: "CONTROL_LOAD_MEMORY_HEADROOM_INSUFFICIENT",
  UNKNOWN: "CONTROL_LOAD_MEMORY_REQUIREMENT_UNKNOWN",
});

function classifyMemoryAdmission(availableBytes, packageSizeBytes, reserveBytes = 512 * 1024 * 1024) {
  if (!Number.isFinite(availableBytes) || !Number.isFinite(packageSizeBytes)) return MEMORY_ADMISSION.UNKNOWN;
  if (availableBytes < packageSizeBytes + reserveBytes) return MEMORY_ADMISSION.INSUFFICIENT;
  if (availableBytes < packageSizeBytes * 2 + reserveBytes) return MEMORY_ADMISSION.TIGHT;
  return MEMORY_ADMISSION.ACCEPTABLE;
}

function compareDecodedPixels(baseline, controlled) {
  if (!baseline || !controlled || baseline.length !== controlled.length) throw new Error("DECODED_PIXEL_BUFFERS_MUST_MATCH");
  let changed = 0;
  let differenceSum = 0;
  for (let index = 0; index < baseline.length; index += 1) {
    const difference = Math.abs(baseline[index] - controlled[index]);
    if (difference > 0) changed += 1;
    differenceSum += difference;
  }
  return {
    pixelwiseAbsoluteDifferenceCount: changed,
    changedValuePercentage: (changed / baseline.length) * 100,
    meanAbsoluteChannelDifference: differenceSum / baseline.length,
    controlPathActive: changed > 0 && differenceSum > 0,
  };
}

function createAbExecutionSpecification(request, controlHash) {
  const specification = {
    modelPackageId: request.modelPackageId,
    modelRevision: request.modelRevision,
    backend: request.backend,
    device: request.device,
    width: request.width,
    height: request.height,
    seed: request.seed,
    steps: request.numInferenceSteps,
    guidanceScale: request.guidanceScale,
    prompt: request.prompt,
    controlHash: controlHash || null,
  };
  return { ...specification, deterministicHash: hash(specification) };
}

function assertAtMostTwoDiagnosticGenerations(executionRecords) {
  const count = (executionRecords || []).filter((entry) => entry?.kind === "baseline" || entry?.kind === "controlled").length;
  if (count > 2) throw new Error("STRUCTURED_CONTROL_DIAGNOSTIC_GENERATION_LIMIT_EXCEEDED");
  return count;
}

function buildQualificationResult({ candidate, memoryBaseline, translationPackage, adapter }) {
  const availableBytes = memoryBaseline.resourceTelemetry?.afterCompile?.systemRam?.availableBytes;
  const admission = classifyMemoryAdmission(availableBytes, candidate.packageSizeBytes);
  const admitted = admission === MEMORY_ADMISSION.ACCEPTABLE || admission === MEMORY_ADMISSION.TIGHT;
  const result = {
    contractName: "ControlModelQualificationResult",
    schemaVersion: "1.0.0",
    controlModelId: candidate.controlModelId,
    source: candidate.source,
    revision: candidate.revision,
    license: candidate.license,
    backend: adapter.runtimeBackend,
    precision: candidate.quantizationState,
    packageSizeBytes: candidate.packageSizeBytes,
    runtimeMemoryMeasurements: memoryBaseline.resourceTelemetry,
    memoryAdmission: admission,
    loadStatus: admitted ? "NOT_RUN" : "BLOCKED_BEFORE_DOWNLOAD",
    compileStatus: admitted ? "NOT_RUN" : "BLOCKED_BEFORE_DOWNLOAD",
    channelType: candidate.supportedConditioningType,
    adapterVersion: adapter.adapterVersion,
    controlPathActive: false,
    pixelDifferenceMetrics: null,
    productionEligible: false,
    capabilityMatrix: { ...adapter.channelCapabilityMatrix(admitted), IDENTITY: CONTROL_STATUS.OUT_OF_SCOPE },
    controlTranslationPackageHash: translationPackage.deterministicHash,
    deterministicHash: null,
  };
  result.deterministicHash = hash({ ...result, deterministicHash: undefined });
  return result;
}

module.exports = { MEMORY_ADMISSION, classifyMemoryAdmission, compareDecodedPixels, createAbExecutionSpecification, assertAtMostTwoDiagnosticGenerations, buildQualificationResult };
