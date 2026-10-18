"use strict";

const fs = require("fs");
const path = require("path");
const {
  resolveVisualRuntimePython,
  runPythonJsonScript,
  checkOpenVinoDiffusionPackage,
  scanRuntimeSafety,
} = require("../lib/yimma-visual-runtime");

const PROJECT_ROOT = path.resolve(__dirname, "..");
const DATA_ROOT = path.join(PROJECT_ROOT, "data", "local-visual-runtime");
const CONTRACT_PATH = path.join(DATA_ROOT, "sd15_openvino_package_contract_v1.json");
const PROBE_ROOT = path.join(DATA_ROOT, "probes", "sd15_openvino_int8_official_v1");
const REQUEST_PATH = path.join(PROBE_ROOT, "package_request.json");
const REPORT_PATH = path.join(PROBE_ROOT, "package_integrity_report.json");
const CONTRACT_INSPECTOR = path.join(PROJECT_ROOT, "python", "local-visual-runtime", "inspect_openvino_diffusion_package.py");
const PACKAGE_QUALIFIER = path.join(PROJECT_ROOT, "python", "local-visual-runtime", "qualify_sd15_openvino_package.py");

function writeJson(filePath, value) {
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  fs.writeFileSync(filePath, `${JSON.stringify(value, null, 2)}\n`, "utf8");
}

function runPackageQualification() {
  const pythonExecutable = resolveVisualRuntimePython();
  const contractRun = runPythonJsonScript(CONTRACT_INSPECTOR, ["--output", CONTRACT_PATH], { pythonExecutable });
  if (!contractRun.ok) {
    return { status: "FAIL", error: "PACKAGE_CONTRACT_INSPECTION_FAILED", details: contractRun };
  }

  const request = {
    packageId: "sd15_openvino_int8_official_v1",
    sourceRepository: "OpenVINO/stable-diffusion-v1-5-int8-ov",
    revision: null,
    license: {
      identifier: "REQUIRES_REVIEW",
      commercialUseStatus: "REQUIRES_REVIEW",
      redistributionStatus: "REQUIRES_REVIEW",
      modelWeightDistributionStatus: "REQUIRES_REVIEW",
      sourceAttributionRequirements: "REQUIRES_REVIEW",
      reviewStatus: "REQUIRES_REVIEW",
    },
    contractPath: CONTRACT_PATH,
    packagePath: path.join(DATA_ROOT, "model-cache", "sd15_openvino_int8_official_v1"),
  };
  writeJson(REQUEST_PATH, request);
  const qualificationRun = runPythonJsonScript(PACKAGE_QUALIFIER, ["--config", REQUEST_PATH, "--report", REPORT_PATH], { pythonExecutable });
  if (!qualificationRun.ok) {
    return { status: "FAIL", error: "PACKAGE_QUALIFICATION_SCRIPT_FAILED", details: qualificationRun };
  }
  const report = qualificationRun.result;
  const contract = JSON.parse(fs.readFileSync(CONTRACT_PATH, "utf8"));
  const localIntegrity = report.localPath && fs.existsSync(report.localPath)
    ? checkOpenVinoDiffusionPackage(report.localPath, contract)
    : null;
  return {
    ...report,
    localIntegrity,
    staticSafetyScan: scanRuntimeSafety(),
    productionExecutionEnabled: false,
    scene3ExecutionEnabled: false,
    candidate5GenerationEnabled: false,
  };
}

if (require.main === module) {
  const result = runPackageQualification();
  console.log(JSON.stringify(result, null, 2));
}

module.exports = { runPackageQualification, CONTRACT_PATH, REPORT_PATH };
