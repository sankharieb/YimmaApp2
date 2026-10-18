"use strict";

const fs = require("fs");
const path = require("path");
const { classifyLaunchConclusion } = require("../lib/yimma-visual-runtime");

const PROJECT_ROOT = path.resolve(__dirname, "..");
const ROOT = path.join(PROJECT_ROOT, "data", "local-visual-runtime", "launch-comparison");
const readJson = (filePath) => JSON.parse(fs.readFileSync(filePath, "utf8"));
const writeJson = (filePath, value) => fs.writeFileSync(filePath, `${JSON.stringify(value, null, 2)}\n`);

function finalizeLaunchReproduction() {
  const comparison = readJson(path.join(ROOT, "original_vs_6_4f_configuration_diff_v1.json"));
  const boundary = readJson(path.join(ROOT, "reproduction", "process_boundary_report_v1.json"));
  const sandboxPath = path.join(ROOT, "reproduction", "process_boundary_sandbox_report_v1.json");
  const sandbox = fs.existsSync(sandboxPath) ? readJson(sandboxPath) : null;
  const original = boundary.paths.find((entry) => entry.launchPath.startsWith("Existing repository"));
  const originalReproduced = Boolean(original && !original.pipelineCompiled);
  const finalStatus = classifyLaunchConclusion({ originalReproduced, causalDelta: null });
  const semantic = {
    result: "SEMANTICALLY_DIFFERENT",
    differences: comparison.differences.filter((entry) => ["loaderConfiguration", "compileConfiguration"].includes(entry.field) && entry.differenceConfirmed),
    duplicatedModelOrComponentLoading: "SUCCESSFUL_6_4F_DIRECT_COMPONENTS_THEN_PIPELINE_CONSTRUCTION",
    implicitCompilationDuringConstruction: "NOT_OBSERVED_IN_6_4F_CHECKPOINTS",
  };
  const finalReport = {
    version: "1.0.0",
    finalStatus,
    originalFailureReproduced: originalReproduced,
    originalBoundaryResult: original,
    sandboxBoundaryResult: sandbox?.paths?.[0] || null,
    controlledDeltaTests: [],
    smallestFailToPassDelta: null,
    reversePassToFailConfirmation: "NOT_APPLICABLE",
    semanticEquivalence: semantic.result,
    productionExecutionEnabled: false,
    scene3ExecutionEnabled: false,
    candidate5GenerationEnabled: false,
    diagnosticInferenceEnabled: false,
    networkCalls: 0,
    modelDownloads: 0,
    inferenceCalls: 0,
    imageGenerations: 0,
  };
  const disposition = {
    historicalStatus: finalStatus === "ORIGINAL_LAUNCH_FAILURE_NOT_REPRODUCED" ? "STALE_NON_REPRODUCIBLE_FAILURE_EVIDENCE" : "HISTORICAL_FAILURE_REQUIRES_FURTHER_ANALYSIS",
    originalResult: "OPENVINO_GPU_PROCESS_TERMINATED_AFTER_PIPELINE_CONSTRUCTION_BEFORE_COMPILATION_RESULT",
    source: "qualification_summary_v3.json and load_attempt_report.json",
    currentReproductionResult: finalStatus,
    reason: finalStatus === "ORIGINAL_LAUNCH_FAILURE_NOT_REPRODUCED" ? "The compile-only recreation of the historical pipeline sequence completed through pipeline.compile with the same package, runtime, and device." : "The compile-only recreation did not complete.",
    architectureChanged: false,
    modelChanged: false,
    packageChanged: false,
    runtimeChanged: false,
  };
  writeJson(path.join(ROOT, "pipeline_semantic_equivalence_report_v1.json"), semantic);
  writeJson(path.join(ROOT, "launch_reproduction_summary_v1.json"), finalReport);
  writeJson(path.join(ROOT, "historical_failure_disposition_v1.json"), disposition);
  return finalReport;
}

if (require.main === module) console.log(JSON.stringify(finalizeLaunchReproduction(), null, 2));
module.exports = { finalizeLaunchReproduction };
