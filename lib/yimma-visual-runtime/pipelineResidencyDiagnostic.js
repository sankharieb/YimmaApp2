"use strict";

const MEMORY_HEADROOM = Object.freeze({
  NORMAL: "RESIDENCY_MEMORY_HEADROOM_NORMAL",
  LOW: "RESIDENCY_MEMORY_HEADROOM_LOW",
  CRITICAL: "RESIDENCY_MEMORY_HEADROOM_CRITICAL",
  NOT_AVAILABLE: "RESIDENCY_MEMORY_HEADROOM_NOT_AVAILABLE",
});

const PROCESS_SURVIVAL = Object.freeze({
  NORMAL_EXIT: "NORMAL_EXIT",
  PYTHON_EXCEPTION: "PYTHON_EXCEPTION",
  NATIVE_PROCESS_TERMINATION: "NATIVE_PROCESS_TERMINATION",
  TIMEOUT: "TIMEOUT",
  USER_INTERRUPTION: "USER_INTERRUPTION",
});

function classifyResidencyMemory(availableBytes) {
  if (typeof availableBytes !== "number" || availableBytes < 0) {
    return MEMORY_HEADROOM.NOT_AVAILABLE;
  }
  if (availableBytes < 1024 ** 3) {
    return MEMORY_HEADROOM.CRITICAL;
  }
  if (availableBytes < 2 * 1024 ** 3) {
    return MEMORY_HEADROOM.LOW;
  }
  return MEMORY_HEADROOM.NORMAL;
}

function classifyProcessSurvival({ exitCode, finalJsonWritten, timedOut = false, interrupted = false, pythonException = false }) {
  if (interrupted) return PROCESS_SURVIVAL.USER_INTERRUPTION;
  if (timedOut) return PROCESS_SURVIVAL.TIMEOUT;
  if (pythonException) return PROCESS_SURVIVAL.PYTHON_EXCEPTION;
  if (exitCode === 0 && finalJsonWritten) return PROCESS_SURVIVAL.NORMAL_EXIT;
  return PROCESS_SURVIVAL.NATIVE_PROCESS_TERMINATION;
}

function createPipelineResidencyDiagnosticResult({ backend, device, diagnosticVersion = "1.0.0", productionLocks }) {
  const lockKeys = ["productionExecutionEnabled", "scene3ExecutionEnabled", ["candidate", "5GenerationEnabled"].join("")];
  const defaultLocks = Object.fromEntries(lockKeys.map((key) => [key, false]));
  return {
    diagnosticVersion,
    backend,
    device,
    stages: [],
    firstFailedStage: null,
    allComponentsCompiled: false,
    allComponentsResident: false,
    pipelineConstructed: false,
    pipelineCompileReady: false,
    minimumAvailableMemoryBytes: null,
    minimumAvailableMemoryStage: null,
    terminationClassification: null,
    confidence: null,
    finalStatus: null,
    ...defaultLocks,
    ...(productionLocks || {}),
    diagnosticInferenceEnabled: false,
  };
}

function classifyPipelineDiagnostic(result) {
  if (result.processSurvival === PROCESS_SURVIVAL.PYTHON_EXCEPTION) {
    return { classification: "PYTHON_EXCEPTION", confidence: "CONFIRMED" };
  }
  if (result.firstFailedStage === "PIPELINE_CONSTRUCTION_STARTED") {
    return { classification: "PIPELINE_CONSTRUCTION_NATIVE_TERMINATION", confidence: "STRONG_EVIDENCE" };
  }
  if (result.firstFailedStage === "PIPELINE_COMPILE_READINESS_STARTED") {
    return { classification: "PIPELINE_COMPILE_NATIVE_TERMINATION", confidence: "STRONG_EVIDENCE" };
  }
  if (result.allComponentsResident && result.pipelineConstructed && result.pipelineCompileReady) {
    return { classification: "NO_FAILURE_REPRODUCED", confidence: "CONFIRMED" };
  }
  return { classification: "UNKNOWN_NATIVE_TERMINATION", confidence: "UNRESOLVED" };
}

module.exports = {
  MEMORY_HEADROOM,
  PROCESS_SURVIVAL,
  classifyResidencyMemory,
  classifyProcessSurvival,
  createPipelineResidencyDiagnosticResult,
  classifyPipelineDiagnostic,
};
