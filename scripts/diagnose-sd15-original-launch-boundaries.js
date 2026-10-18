"use strict";

const fs = require("fs");
const path = require("path");
const { spawnSync } = require("child_process");
const { resolveVisualRuntimePython, runPythonJsonScript } = require("../lib/yimma-visual-runtime");

const PROJECT_ROOT = path.resolve(__dirname, "..");
const DATA_ROOT = path.join(PROJECT_ROOT, "data", "local-visual-runtime");
const OUTPUT_ROOT = path.join(DATA_ROOT, "launch-comparison", "reproduction");
const CONFIG_PATH = path.join(DATA_ROOT, "sd15_original_launch_reproduction_request_v1.json");
const PYTHON_SCRIPT = path.join(PROJECT_ROOT, "python", "local-visual-runtime", "reproduce_sd15_original_launch_compile_only.py");
const pythonExecutable = resolveVisualRuntimePython();

function readJson(filePath) { return fs.existsSync(filePath) ? JSON.parse(fs.readFileSync(filePath, "utf8")) : null; }
function writeJson(filePath, value) { fs.mkdirSync(path.dirname(filePath), { recursive: true }); fs.writeFileSync(filePath, `${JSON.stringify(value, null, 2)}\n`); }
function pathResult(name, outputPath, spawnResult, launchPath) {
  const result = readJson(outputPath);
  const error = spawnResult.error ? {
    message: spawnResult.error.message,
    code: spawnResult.error.code,
    errno: spawnResult.error.errno,
    syscall: spawnResult.error.syscall,
    path: spawnResult.error.path,
  } : null;
  const checkpoints = result?.checkpoints || [];
  const checkpointNames = checkpoints.map((entry) => entry.checkpoint);
  return {
    launchPath,
    attempted: true,
    processCreated: !spawnResult.error,
    pythonStarted: Boolean(result?.pythonStarted),
    openvinoImported: Boolean(result?.openvinoImported),
    gpuVisible: Boolean(result?.gpuVisible),
    packageValidated: Boolean(result?.packageValidated),
    pipelineConstructed: Boolean(result?.pipelineConstructed),
    pipelineCompiled: Boolean(result?.pipelineCompiled),
    exitCode: spawnResult.status,
    lastCheckpoint: checkpointNames.at(-1) || "NOT_STARTED",
    stdoutCaptured: true,
    stderrCaptured: true,
    permissionError: error?.code === "EPERM" ? error : null,
    error: error || result?.error || null,
    outputPath,
    stdout: spawnResult.stdout || "",
    stderr: spawnResult.stderr || "",
  };
}

function directPowerShell(name) {
  const outputPath = path.join(OUTPUT_ROOT, `${name}_result.json`);
  const command = `& '${pythonExecutable.replace(/'/g, "''")}' '${PYTHON_SCRIPT.replace(/'/g, "''")}' --config '${CONFIG_PATH.replace(/'/g, "''")}' --output '${outputPath.replace(/'/g, "''")}'`;
  const result = spawnSync("powershell", ["-NoProfile", "-Command", command], { cwd: PROJECT_ROOT, encoding: "utf8", shell: false });
  return pathResult(name, outputPath, result, "PowerShell -> venv Python");
}

function nodeChild(name) {
  const outputPath = path.join(OUTPUT_ROOT, `${name}_result.json`);
  const result = spawnSync(pythonExecutable, [PYTHON_SCRIPT, "--config", CONFIG_PATH, "--output", outputPath], { cwd: PROJECT_ROOT, encoding: "utf8", shell: false });
  return pathResult(name, outputPath, result, "Node child_process -> venv Python");
}

function repositoryBridge(name) {
  const outputPath = path.join(OUTPUT_ROOT, `${name}_result.json`);
  const bridge = runPythonJsonScript(PYTHON_SCRIPT, ["--config", CONFIG_PATH, "--output", outputPath], { pythonExecutable, cwd: PROJECT_ROOT });
  return {
    ...pathResult(name, outputPath, { status: bridge.status, stdout: bridge.stdout, stderr: bridge.stderr, error: bridge.errorDetails }, "Existing repository Python bridge -> venv Python"),
    bridgeOk: bridge.ok,
    bridgeError: bridge.error || null,
  };
}

function runBoundaryDiagnostics({ includeSandbox = false, onlySandbox = false } = {}) {
  fs.mkdirSync(OUTPUT_ROOT, { recursive: true });
  const paths = onlySandbox ? [] : [directPowerShell("path_a_powershell"), nodeChild("path_b_node_child"), repositoryBridge("path_c_repository_bridge")];
  if (includeSandbox) paths.push(nodeChild("path_d_codex_sandbox_node_child"));
  const report = { version: "1.0.0", pythonExecutable, paths, generatedAt: new Date().toISOString() };
  writeJson(path.join(OUTPUT_ROOT, onlySandbox ? "process_boundary_sandbox_report_v1.json" : "process_boundary_report_v1.json"), report);
  return report;
}

if (require.main === module) console.log(JSON.stringify(runBoundaryDiagnostics({ includeSandbox: process.argv.includes("--include-sandbox") || process.argv.includes("--only-sandbox"), onlySandbox: process.argv.includes("--only-sandbox") }), null, 2));
module.exports = { runBoundaryDiagnostics };
