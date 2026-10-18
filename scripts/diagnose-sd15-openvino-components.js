"use strict";

const path = require("path");
const { resolveVisualRuntimePython, runPythonJsonScript } = require("../lib/yimma-visual-runtime");

const PROJECT_ROOT = path.resolve(__dirname, "..");
const DATA_ROOT = path.join(PROJECT_ROOT, "data", "local-visual-runtime");
const CONFIG_PATH = path.join(DATA_ROOT, "sd15_openvino_component_diagnostic_request_v1.json");
const OUTPUT_PATH = path.join(DATA_ROOT, "compile-diagnostics", "sd15_openvino", "compile_diagnostic_summary_v1.json");
const PYTHON_SCRIPT = path.join(PROJECT_ROOT, "python", "local-visual-runtime", "diagnose_sd15_openvino_components.py");

function runComponentDiagnostics() {
  return runPythonJsonScript(PYTHON_SCRIPT, ["--config", CONFIG_PATH, "--output", OUTPUT_PATH], {
    pythonExecutable: resolveVisualRuntimePython(),
  });
}

if (require.main === module) {
  const result = runComponentDiagnostics();
  console.log(JSON.stringify(result, null, 2));
}

module.exports = { runComponentDiagnostics, CONFIG_PATH, OUTPUT_PATH };
