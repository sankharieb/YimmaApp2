"use strict";

const fs = require("fs");
const path = require("path");

const PROJECT_ROOT = path.resolve(__dirname, "..");
const SUMMARY_PATH = path.join(
  PROJECT_ROOT,
  "data",
  "local-visual-runtime",
  "compile-diagnostics",
  "sd15_openvino",
  "compile_diagnostic_summary_v1.json"
);

function finalizeComponentDiagnostic() {
  const summary = JSON.parse(fs.readFileSync(SUMMARY_PATH, "utf8"));
  const allCompiled = summary.componentResults.length === 4 && summary.componentResults.every((entry) => entry.compileResult === "PASS");
  if (allCompiled) {
    summary.individualComponentCompilation = "PASS";
    summary.rootCauseClassification = "UNKNOWN_NATIVE_TERMINATION";
    summary.rootCauseConfidence = "UNRESOLVED";
    summary.status = "OPENVINO_SD15_COMPILE_FAILURE_UNRESOLVED";
    summary.recommendedRemediationClass = "PIPELINE_LEVEL_COMPILE_RESIDENCY_DIAGNOSTICS";
    summary.pipelineLevelEvidence = {
      priorPipelineLoadResult: "terminated after pipeline construction without a durable compile result",
      individualComponentsCompileInFreshProcesses: true,
      combinedCompileAttemptedInThisSprint: false,
      inferenceAttemptedInThisSprint: false,
    };
  }
  fs.writeFileSync(SUMMARY_PATH, `${JSON.stringify(summary, null, 2)}\n`, "utf8");
  return summary;
}

if (require.main === module) {
  console.log(JSON.stringify(finalizeComponentDiagnostic(), null, 2));
}

module.exports = { finalizeComponentDiagnostic, SUMMARY_PATH };
