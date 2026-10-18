"use strict";

const fs = require("fs");
const path = require("path");
const {
  assertSingleInferenceAllowed,
  isDiagnosticPathExcludedFromProduction,
  validateDiagnosticRequest,
} = require("../lib/yimma-visual-runtime/localDiagnosticInference");
const { resolveVisualRuntimePython, runPythonJsonScript } = require("../lib/yimma-visual-runtime");

const PROJECT_ROOT = path.resolve(__dirname, "..");
const DATA_ROOT = path.join(PROJECT_ROOT, "data", "local-visual-runtime");
const REQUEST_PATH = path.join(DATA_ROOT, "sd15_diagnostic_inference_request_v1.json");
const OUTPUT_ROOT = path.join(DATA_ROOT, "diagnostics", "sd15_openvino_6_4h");
const EXECUTION_PATH = path.join(OUTPUT_ROOT, "diagnostic_execution_v1.json");
const OUTPUT_PATH = path.join(OUTPUT_ROOT, "diagnostic_output.png");
const PYTHON_SCRIPT = path.join(PROJECT_ROOT, "python", "local-visual-runtime", "run_sd15_diagnostic_inference.py");

function readRequest() {
  return JSON.parse(fs.readFileSync(REQUEST_PATH, "utf8"));
}

function verifySafety(request) {
  const validation = validateDiagnosticRequest(request);
  if (!validation.valid) throw new Error(`INVALID_DIAGNOSTIC_REQUEST:${validation.errors.join(",")}`);
  if (!isDiagnosticPathExcludedFromProduction(path.relative(PROJECT_ROOT, OUTPUT_PATH))) {
    throw new Error("DIAGNOSTIC_OUTPUT_PATH_NOT_ISOLATED");
  }
  const gitignore = fs.readFileSync(path.join(PROJECT_ROOT, ".gitignore"), "utf8");
  if (!gitignore.includes("data/local-visual-runtime/diagnostics/")) {
    throw new Error("DIAGNOSTIC_DIRECTORY_NOT_GITIGNORED");
  }
  assertSingleInferenceAllowed(EXECUTION_PATH, OUTPUT_PATH, request);
}

function runLocalDiagnostic() {
  const request = readRequest();
  verifySafety(request);
  fs.mkdirSync(OUTPUT_ROOT, { recursive: true });
  fs.copyFileSync(REQUEST_PATH, path.join(OUTPUT_ROOT, "diagnostic_request_v1.json"));
  const result = runPythonJsonScript(PYTHON_SCRIPT, ["--config", REQUEST_PATH, "--output-root", OUTPUT_ROOT], {
    pythonExecutable: resolveVisualRuntimePython(),
  });
  if (!result.ok) {
    throw new Error(`LOCAL_DIAGNOSTIC_PYTHON_FAILED:${result.error}`);
  }
  return result.result;
}

if (require.main === module) {
  try {
    console.log(JSON.stringify(runLocalDiagnostic(), null, 2));
  } catch (error) {
    console.error(error instanceof Error ? error.message : error);
    process.exit(1);
  }
}

module.exports = { REQUEST_PATH, OUTPUT_ROOT, EXECUTION_PATH, OUTPUT_PATH, verifySafety, runLocalDiagnostic };
