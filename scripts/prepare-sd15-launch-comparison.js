"use strict";

const fs = require("fs");
const path = require("path");
const {
  createLaunchConfigurationFingerprint,
  configurationDiff,
  stableJson,
} = require("../lib/yimma-visual-runtime");

const PROJECT_ROOT = path.resolve(__dirname, "..");
const DATA_ROOT = path.join(PROJECT_ROOT, "data", "local-visual-runtime");
const OUTPUT_ROOT = path.join(DATA_ROOT, "launch-comparison");
const loadJson = (filePath) => JSON.parse(fs.readFileSync(filePath, "utf8"));
const writeJson = (filePath, value) => { fs.mkdirSync(path.dirname(filePath), { recursive: true }); fs.writeFileSync(filePath, `${JSON.stringify(value, null, 2)}\n`); };

function buildComparison() {
  const originalRequestPath = path.join(DATA_ROOT, "sd15_openvino_load_request_v1.json");
  const residencyRequestPath = path.join(DATA_ROOT, "sd15_openvino_pipeline_residency_request_v1.json");
  const originalRequest = loadJson(originalRequestPath);
  const residencyRequest = loadJson(residencyRequestPath);
  const shared = {
    pythonExecutable: path.join(PROJECT_ROOT, ".venv-yimma-visual", "Scripts", "python.exe"),
    pythonVersion: "3.12.13",
    workingDirectory: PROJECT_ROOT,
    modelPackagePath: originalRequest.cacheDir,
    modelRevision: originalRequest.revision,
    pipelineClass: "OVStableDiffusionPipeline",
    deviceConfiguration: { device: "GPU" },
    runtimeVersions: residencyRequest.runtimeVersions,
  };
  const original = createLaunchConfigurationFingerprint({
    ...shared,
    entrypoint: "historical_sd15_openvino_load_attempt",
    parentRuntime: "NOT_AVAILABLE_HISTORICAL",
    environment: { OPENVINO_TELEMETRY_OFF: "NOT_AVAILABLE_HISTORICAL" },
    loaderConfiguration: { compile: false, localFilesOnly: "NOT_AVAILABLE_HISTORICAL", reshape: { width: originalRequest.width, height: originalRequest.height, batchSize: 1, numImagesPerPrompt: 1 } },
    compileConfiguration: { method: "pipeline.compile", componentPrecompile: false },
    launchMethod: "NOT_AVAILABLE_HISTORICAL",
    subprocessConfiguration: { shell: "NOT_AVAILABLE_HISTORICAL", stdout: "NOT_AVAILABLE_HISTORICAL", stderr: "NOT_AVAILABLE_HISTORICAL", buffering: "NOT_AVAILABLE_HISTORICAL" },
  });
  const successful = createLaunchConfigurationFingerprint({
    ...shared,
    entrypoint: "python/local-visual-runtime/diagnose_sd15_pipeline_residency.py",
    parentRuntime: "Python parent -> Python child",
    environment: {},
    loaderConfiguration: { compile: false, localFilesOnly: true, reshape: "NOT_CALLED" },
    compileConfiguration: { method: "Core.compile_model then pipeline.compile", componentPrecompile: true },
    launchMethod: "Python subprocess.run(shell=false)",
    subprocessConfiguration: { shell: false, stdout: "captured", stderr: "captured", buffering: "text" },
  });
  const fields = ["entrypoint", "parentRuntime", "pythonExecutable", "pythonVersion", "workingDirectory", "environmentFingerprint", "modelPackagePath", "modelRevision", "pipelineClass", "loaderConfiguration", "deviceConfiguration", "compileConfiguration", "launchMethod", "subprocessConfiguration", "runtimeVersions"];
  const differences = configurationDiff(original, successful, fields).map((entry) => ({
    ...entry,
    potentiallyCausal: ["parentRuntime", "environmentFingerprint", "loaderConfiguration", "compileConfiguration", "launchMethod", "subprocessConfiguration"].includes(entry.field) && entry.differenceConfirmed,
    evidence: entry.differenceConfirmed ? ["historical load request", "6.4F residency request and harness source"] : ["matching recorded configuration"],
  }));
  const comparison = { comparisonVersion: "1.0.0", original, successful, differences, generatedBeforeReproduction: true };
  const evidenceIndex = {
    version: "1.0.0",
    evidence: [
      { id: "original_load_request", path: originalRequestPath },
      { id: "original_load_attempt", path: path.join(DATA_ROOT, "probes", "sd15_openvino_int8_official_v1", "load_attempt_report.json") },
      { id: "package_integrity", path: path.join(DATA_ROOT, "probes", "sd15_openvino_int8_official_v1", "package_integrity_report.json") },
      { id: "component_diagnostic", path: path.join(DATA_ROOT, "compile-diagnostics", "sd15_openvino", "compile_diagnostic_summary_v1.json") },
      { id: "residency_diagnostic", path: path.join(DATA_ROOT, "pipeline-residency-diagnostics", "sd15_openvino", "pipeline_residency_summary_v1.json") },
    ],
  };
  writeJson(path.join(OUTPUT_ROOT, "original_vs_6_4f_configuration_diff_v1.json"), comparison);
  writeJson(path.join(OUTPUT_ROOT, "evidence_index_v1.json"), evidenceIndex);
  const lines = ["# Original vs Sprint 6.4F Configuration Diff", "", "Generated before reproduction: true", "", `Original fingerprint: \`${original.fingerprintId}\``, `Successful fingerprint: \`${successful.fingerprintId}\``, "", "| Field | Confirmed difference | Potentially causal |", "| --- | --- | --- |", ...differences.map((entry) => `| ${entry.field} | ${entry.differenceConfirmed} | ${entry.potentiallyCausal} |`), "", "## Semantic comparison", "", "SEMANTICALLY_DIFFERENT: the successful harness precompiles and retains all components before constructing the pipeline; the historical path did not record that behavior and reshaped before compile.", "", "Historical unknown values are explicitly retained as NOT_AVAILABLE_HISTORICAL."];
  fs.writeFileSync(path.join(OUTPUT_ROOT, "original_vs_6_4f_configuration_diff_v1.md"), `${lines.join("\n")}\n`);
  return comparison;
}

if (require.main === module) console.log(stableJson(buildComparison()));
module.exports = { buildComparison };
