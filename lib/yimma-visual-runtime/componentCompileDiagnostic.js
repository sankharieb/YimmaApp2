"use strict";

const ROOT_CAUSE_CONFIDENCE = Object.freeze({
  CONFIRMED: "CONFIRMED",
  STRONG_EVIDENCE: "STRONG_EVIDENCE",
  SUSPECTED: "SUSPECTED",
  UNRESOLVED: "UNRESOLVED",
});

function createComponentDiagnosticResult(componentId, packageRevision, device) {
  return {
    componentId,
    packageRevision,
    device,
    modelReadResult: "NOT_RUN",
    compileResult: "NOT_RUN",
    compileDurationMs: "NOT_AVAILABLE",
    memoryBeforeCompile: "NOT_AVAILABLE",
    memoryAfterCompile: "NOT_AVAILABLE",
    exitCode: "NOT_AVAILABLE",
    lastCheckpoint: "NOT_STARTED",
    errorEvidence: null,
  };
}

function classifyCompileDiagnostic(componentResults) {
  const firstFailure = componentResults.find((result) => result.compileResult !== "PASS");
  if (!firstFailure) {
    return {
      firstFailedComponent: null,
      firstFailedStage: null,
      rootCauseClassification: "NOT_APPLICABLE",
      rootCauseConfidence: ROOT_CAUSE_CONFIDENCE.CONFIRMED,
      recommendedRemediationClass: "PIPELINE_LEVEL_INVESTIGATION_ONLY",
    };
  }

  const componentPrefix = String(firstFailure.componentId || "unknown").toUpperCase();
  const compileStarted = firstFailure.lastCheckpoint === "COMPILE_STARTED";
  return {
    firstFailedComponent: firstFailure.componentId,
    firstFailedStage: compileStarted ? "COMPILE_STARTED" : firstFailure.lastCheckpoint,
    rootCauseClassification: compileStarted
      ? `${componentPrefix}_GPU_COMPILE_FAILURE`
      : "UNKNOWN_NATIVE_TERMINATION",
    rootCauseConfidence: compileStarted
      ? ROOT_CAUSE_CONFIDENCE.STRONG_EVIDENCE
      : ROOT_CAUSE_CONFIDENCE.UNRESOLVED,
    recommendedRemediationClass: compileStarted
      ? "MEASURE_COMPONENT_COMPILATION_FAILURE_BEFORE_REMEDIATION"
      : "IMPROVE_NATIVE_TERMINATION_OBSERVABILITY",
  };
}

module.exports = {
  ROOT_CAUSE_CONFIDENCE,
  createComponentDiagnosticResult,
  classifyCompileDiagnostic,
};
