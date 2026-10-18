"use strict";

const fs = require("fs");
const path = require("path");
const { resolveVisualRuntimePython, runPythonJsonScript } = require("../lib/yimma-visual-runtime");
const { OPTION, buildBlockedResult } = require("../lib/yimma-visual-runtime/compressedControlQualification");

const ROOT = path.resolve(__dirname, "..");
const DATA = path.join(ROOT, "data", "local-visual-runtime");
const OUTPUT = path.join(DATA, "control-qualification");
const REQUEST = path.join(DATA, "sd15_diagnostic_inference_request_v1.json");
const BASELINE = path.join(OUTPUT, "compressed_control_memory_baseline_v1.json");
const CAPABILITIES = path.join(OUTPUT, "openvino_controlnet_capability_report_v1.json");
const RESULT = path.join(OUTPUT, "compressed_control_qualification_result_v1.json");
const OPTION_A_DISCOVERY = path.join(DATA, "compressed_control_option_a_discovery_v1.json");
const BASELINE_PROBE = path.join(ROOT, "python", "local-visual-runtime", "measure_sd15_control_memory_headroom.py");
const CAPABILITY_PROBE = path.join(ROOT, "python", "local-visual-runtime", "probe_openvino_controlnet_capabilities.py");

function readJson(file) { return JSON.parse(fs.readFileSync(file, "utf8")); }
function writeJson(file, value) { fs.mkdirSync(path.dirname(file), { recursive: true }); fs.writeFileSync(file, `${JSON.stringify(value, null, 2)}\n`); }

function buildQualificationFromEvidence(baseMemoryBaseline, capabilities) {
  const optionA = readJson(OPTION_A_DISCOVERY);
  const attempts = [{
    option: OPTION.A,
    status: optionA.result,
    executed: false,
    discovery: optionA,
    packageIntegrity: "NOT_RUN_NO_CANDIDATE",
    loadResult: "NOT_RUN_NO_CANDIDATE",
    compileResult: "NOT_RUN_NO_CANDIDATE",
    realMemoryAdmission: "NOT_RUN_NO_CANDIDATE",
  }];
  const blockers = [optionA.result];
  let optionBStatus;
  if (!capabilities.controlNetLoadAdapterAvailable) {
    optionBStatus = "INT8_LOCAL_CONVERSION_FAILED";
    blockers.push(optionBStatus);
  } else if (!capabilities.supportedInt8ConversionPathProven) {
    optionBStatus = "INT8_LOCAL_CONVERSION_FAILED";
    blockers.push(optionBStatus);
  } else {
    optionBStatus = "CONTROL_MODEL_LICENSE_UNRESOLVED";
    blockers.push(optionBStatus);
  }
  attempts.push({
    option: OPTION.B,
    status: optionBStatus,
    executed: false,
    sourceModel: "lllyasviel/control_v11p_sd15_openpose",
    revision: null,
    license: null,
    conversionAttempted: false,
    packageIntegrity: "NOT_RUN_UNSUPPORTED_EXECUTION_PATH",
    loadResult: "NOT_RUN_UNSUPPORTED_EXECUTION_PATH",
    compileResult: "NOT_RUN_UNSUPPORTED_EXECUTION_PATH",
    realMemoryAdmission: "NOT_RUN_UNSUPPORTED_EXECUTION_PATH",
    reason: capabilities.controlNetLoadAdapterAvailable ? "Installed runtime has not proven a supported local ControlNet INT8 conversion path and source metadata could not be resolved through the configured network proxy." : "Installed Optimum Intel runtime does not expose a ControlNet load adapter, so conversion would not produce a supported executable path.",
  });
  const optionCStatus = capabilities.supportedInt4ConversionPathProven ? "NOT_EVALUATED_BECAUSE_INT8_PATH_NOT_SAFELY_RESOLVED" : "INT4_UNSUPPORTED";
  attempts.push({ option: OPTION.C, status: optionCStatus, executed: false, conversionAttempted: false, packageIntegrity: "NOT_RUN", loadResult: "NOT_RUN", compileResult: "NOT_RUN", realMemoryAdmission: "NOT_RUN" });
  blockers.push(optionCStatus);
  const translationStatus = {
    POSE: "TRANSLATION_READY_NOT_NEURALLY_EXECUTED",
    ENTITY_REGION: "TRANSLATION_ONLY",
    DEPTH: "TRANSLATION_ONLY",
    ATTENTION: "TRANSLATION_ONLY",
    CONTACT_MAP: "TRANSLATION_ONLY_EFFECTIVE_PROVENANCE_PRESERVED",
  };
  const result = buildBlockedResult({ baseMemoryBaseline, translationStatus, attempts, blockers, capabilities });
  result.diagnosticId = "compressed_structural_control_6_4i_1_v1";
  result.optionADiscoveryPath = path.relative(ROOT, OPTION_A_DISCOVERY).replace(/\\/g, "/");
  result.outputPaths = { baseMemoryBaseline: path.relative(ROOT, BASELINE).replace(/\\/g, "/"), capabilities: path.relative(ROOT, CAPABILITIES).replace(/\\/g, "/") };
  result.recommendation = "Do not begin identity qualification. Resolve one structural-control blocker: install or document a supported Optimum/OpenVINO ControlNet load-and-compile adapter, then repeat Option B with a license-resolved pinned source revision.";
  writeJson(RESULT, result);
  return result;
}

function runQualification() {
  const python = resolveVisualRuntimePython();
  const baselineRun = runPythonJsonScript(BASELINE_PROBE, ["--config", REQUEST, "--output", BASELINE], { pythonExecutable: python });
  if (!baselineRun.ok || baselineRun.result?.status !== "PASS") throw new Error(`BASE_RUNTIME_REGRESSION_BLOCKED:${baselineRun.error || baselineRun.result?.blockers?.join(",") || "unknown"}`);
  const capabilityRun = runPythonJsonScript(CAPABILITY_PROBE, ["--output", CAPABILITIES], { pythonExecutable: python });
  if (!capabilityRun.ok) throw new Error(`CONTROL_CAPABILITY_PROBE_FAILED:${capabilityRun.error}`);
  return buildQualificationFromEvidence(baselineRun.result, capabilityRun.result);
}

if (require.main === module) {
  try { console.log(JSON.stringify(runQualification(), null, 2)); } catch (error) { console.error(error.stack || error.message); process.exit(1); }
}

module.exports = { runQualification, buildQualificationFromEvidence, BASELINE, CAPABILITIES, RESULT };
