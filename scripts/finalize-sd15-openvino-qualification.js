"use strict";

const fs = require("fs");
const path = require("path");
const { scanRuntimeSafety } = require("../lib/yimma-visual-runtime");

const PROJECT_ROOT = path.resolve(__dirname, "..");
const DATA_ROOT = path.join(PROJECT_ROOT, "data", "local-visual-runtime");
const PACKAGE_REPORT_PATH = path.join(DATA_ROOT, "probes", "sd15_openvino_int8_official_v1", "package_integrity_report.json");
const OUTPUT_PATH = path.join(DATA_ROOT, "qualification_summary_v3.json");
const LOAD_ATTEMPT_PATH = path.join(DATA_ROOT, "probes", "sd15_openvino_int8_official_v1", "load_attempt_report.json");

function writeJson(filePath, value) {
  fs.writeFileSync(filePath, `${JSON.stringify(value, null, 2)}\n`, "utf8");
}

function finalizeQualification() {
  const packageReport = JSON.parse(fs.readFileSync(PACKAGE_REPORT_PATH, "utf8"));
  const summary = {
    sprint: "6.4D",
    status: "SD15_OPENVINO_PACKAGE_BLOCKED",
    generatedAt: new Date().toISOString(),
    optionA: {
      packageId: packageReport.packageId,
      sourceRepository: packageReport.sourceRepository,
      revision: packageReport.resolvedRevision,
      localPath: packageReport.localPath,
      diskBytes: packageReport.diskBytes,
      packageIntegrityStatus: packageReport.integrity.status,
      loadEligible: packageReport.integrity.loadEligible,
      license: packageReport.license,
    },
    selectedPackage: "sd15_openvino_int8_official_v1",
    modelLoadStatus: "LOAD_FAILED_NO_RESULT",
    executionMode: "NOT_AVAILABLE",
    openVinoDevice: "GPU",
    diagnosticExecuted: false,
    diagnosticLocalImageGenerations: 0,
    modelExecutionCapability: "FAIL",
    blockers: [
      "OPENVINO_GPU_PROCESS_TERMINATED_AFTER_PIPELINE_CONSTRUCTION_BEFORE_COMPILATION_RESULT",
      "NO_DIAGNOSTIC_INFERENCE_PERMITTED_AFTER_LOAD_FAILURE",
    ],
    runtimeEvidence: {
      pipelineReached: true,
      safetyCheckerDisabledByLoader: true,
      resultFileUpdated: false,
      activePythonProcessAfterAttempt: false,
      windowsApplicationErrorFound: false,
    },
    productionExecutionEnabled: false,
    scene3ExecutionEnabled: false,
    candidate5GenerationEnabled: false,
    cloudInferenceCalls: 0,
    paidProviderCalls: 0,
    productionImageGenerations: 0,
    networkDownloadActivity: 2,
    staticSafetyScan: scanRuntimeSafety(),
  };
  writeJson(OUTPUT_PATH, summary);
  writeJson(LOAD_ATTEMPT_PATH, {
    packageId: summary.selectedPackage,
    backend: "openvino_gpu",
    device: "GPU",
    packageIntegrityStatus: summary.optionA.packageIntegrityStatus,
    loadEligible: summary.optionA.loadEligible,
    modelLoadStatus: summary.modelLoadStatus,
    diagnosticExecuted: false,
    blockers: summary.blockers,
    productionExecutionEnabled: false,
    scene3ExecutionEnabled: false,
    candidate5GenerationEnabled: false,
  });
  return summary;
}

if (require.main === module) {
  console.log(JSON.stringify(finalizeQualification(), null, 2));
}

module.exports = { finalizeQualification, OUTPUT_PATH };
