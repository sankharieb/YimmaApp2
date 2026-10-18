"use strict";

const path = require("path");
const { resolveVisualRuntimePython, runPythonJsonScript } = require("../lib/yimma-visual-runtime");

const PROJECT_ROOT = path.resolve(__dirname, "..");
const DATA_ROOT = path.join(PROJECT_ROOT, "data", "local-visual-runtime");
const CONFIG_PATH = path.join(DATA_ROOT, "sd15_openvino_pipeline_residency_request_v1.json");
const OUTPUT_ROOT = path.join(DATA_ROOT, "pipeline-residency-diagnostics", "sd15_openvino");
const PYTHON_SCRIPT = path.join(PROJECT_ROOT, "python", "local-visual-runtime", "diagnose_sd15_pipeline_residency.py");

function runPipelineResidencyDiagnostics() {
  return runPythonJsonScript(PYTHON_SCRIPT, ["--config", CONFIG_PATH, "--output-root", OUTPUT_ROOT], {
    pythonExecutable: resolveVisualRuntimePython(),
  });
}

if (require.main === module) {
  console.log(JSON.stringify(runPipelineResidencyDiagnostics(), null, 2));
}

module.exports = { runPipelineResidencyDiagnostics, CONFIG_PATH, OUTPUT_ROOT };
