"use strict";

const fs = require("fs");
const path = require("path");
const { spawnSync } = require("child_process");
const { detectPythonExecutable } = require("./runtimeDiagnostics");

const PROJECT_ROOT = path.resolve(__dirname, "..", "..");
const DEFAULT_VENV_PATH = path.join(PROJECT_ROOT, ".venv-yimma-visual");

function toPowerShellSingleQuoted(value) {
  return `'${String(value).replace(/'/g, "''")}'`;
}

function resolveVisualRuntimePython(overridePath) {
  const venvPython = path.join(DEFAULT_VENV_PATH, "Scripts", "python.exe");
  const candidates = [overridePath, process.env.YIMMA_VISUAL_RUNTIME_PYTHON, venvPython, detectPythonExecutable()].filter(Boolean);
  for (const candidate of candidates) {
    if (fs.existsSync(candidate)) {
      return candidate;
    }
  }
  return null;
}

function runPythonJsonScript(scriptPath, args = [], options = {}) {
  const pythonExecutable = resolveVisualRuntimePython(options.pythonExecutable);
  if (!pythonExecutable) {
    return {
      ok: false,
      pythonExecutable: null,
      error: "PYTHON_EXECUTABLE_UNAVAILABLE",
    };
  }

  const env = {
    ...process.env,
    OPENVINO_TELEMETRY_OFF: "1",
    ...options.env,
  };

  let result = spawnSync(pythonExecutable, [scriptPath, ...args], {
    encoding: "utf8",
    shell: false,
    cwd: options.cwd || PROJECT_ROOT,
    env,
  });

  if (result.error && result.error.code === "EPERM") {
    const psCommand = `& ${toPowerShellSingleQuoted(pythonExecutable)} ${[
      scriptPath,
      ...args,
    ]
      .map(toPowerShellSingleQuoted)
      .join(" ")}`;
    result = spawnSync(
      "powershell",
      ["-NoProfile", "-Command", psCommand],
      {
        encoding: "utf8",
        shell: false,
        cwd: options.cwd || PROJECT_ROOT,
        env,
      }
    );
  }

  if (result.status !== 0) {
    return {
      ok: false,
      pythonExecutable,
      status: result.status,
      stdout: result.stdout || "",
      stderr: result.stderr || "",
      error: "PYTHON_SCRIPT_FAILED",
      errorDetails: result.error
        ? {
            message: result.error.message,
            code: result.error.code,
            errno: result.error.errno,
            syscall: result.error.syscall,
            path: result.error.path,
          }
        : null,
    };
  }

  const stdout = result.stdout || "";
  const normalizedStdout = stdout.trim();
  let parsed;
  try {
    parsed = JSON.parse(normalizedStdout);
  } catch {
    const lastBrace = normalizedStdout.lastIndexOf("{");
    if (lastBrace >= 0) {
      try {
        parsed = JSON.parse(normalizedStdout.slice(lastBrace));
      } catch {
        parsed = null;
      }
    }
    if (!parsed) {
      return {
        ok: false,
        pythonExecutable,
        status: result.status,
        stdout,
        stderr: result.stderr || "",
        error: "PYTHON_SCRIPT_OUTPUT_NOT_JSON",
      };
    }
  }

  return {
    ok: true,
    pythonExecutable,
    status: result.status,
    result: parsed,
  };
}

module.exports = {
  DEFAULT_VENV_PATH,
  resolveVisualRuntimePython,
  runPythonJsonScript,
};
