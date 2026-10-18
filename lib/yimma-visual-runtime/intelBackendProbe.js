"use strict";

const path = require("path");
const {
  BACKEND_SELECTION_STATUSES,
  OVERALL_RUNTIME_STATUSES,
  NOT_AVAILABLE,
} = require("./localExecutorCapability");
const { runPythonJsonScript } = require("./pythonRuntimeBridge");

const PROJECT_ROOT = path.resolve(__dirname, "..", "..");
const PYTHON_PROBE_SCRIPT = path.join(PROJECT_ROOT, "python", "local-visual-runtime", "probe_intel_runtime.py");
const PYTORCH_WINDOWS_MIN_DRIVER = "32.0.101.8801";

function compareVersionStrings(left, right) {
  const leftParts = String(left || "")
    .split(".")
    .map((part) => Number.parseInt(part, 10) || 0);
  const rightParts = String(right || "")
    .split(".")
    .map((part) => Number.parseInt(part, 10) || 0);
  const length = Math.max(leftParts.length, rightParts.length);
  for (let index = 0; index < length; index += 1) {
    const delta = (leftParts[index] || 0) - (rightParts[index] || 0);
    if (delta !== 0) {
      return delta;
    }
  }
  return 0;
}

function selectIntelBackend(hostInspection) {
  const driverVersion = hostInspection.gpuDriverVersion || NOT_AVAILABLE;
  const pytorchDriverCompatible =
    driverVersion !== NOT_AVAILABLE && compareVersionStrings(driverVersion, PYTORCH_WINDOWS_MIN_DRIVER) >= 0;

  const evaluatedBackends = [
    {
      backendId: "pytorch_xpu",
      status: pytorchDriverCompatible
        ? BACKEND_SELECTION_STATUSES.BLOCKED
        : BACKEND_SELECTION_STATUSES.REJECTED,
      reason: pytorchDriverCompatible
        ? "RUNTIME_NOT_INSTALLED"
        : "INTEL_DRIVER_BELOW_PYTORCH_WINDOWS_MINIMUM",
      requiredMinimumDriver: PYTORCH_WINDOWS_MIN_DRIVER,
      installedDriverVersion: driverVersion,
    },
    {
      backendId: "openvino_gpu",
      status: BACKEND_SELECTION_STATUSES.SELECTED,
      reason: "OFFICIAL_WINDOWS_ARC_SUPPORT_AND_GPU_RUNTIME_PROBE_PLANNED",
      installedDriverVersion: driverVersion,
    },
  ];

  return {
    selectedBackend: "openvino_gpu",
    selectedRuntimeFamily: "openvino",
    driverCompatibilityStatus: "RUNTIME_PROBE_REQUIRED",
    evaluatedBackends,
  };
}

function probeSelectedIntelBackend({ backendSelection, pythonExecutable, outputPath, env }) {
  const args = [
    "--backend",
    backendSelection.selectedBackend,
    "--driver-version",
    backendSelection.evaluatedBackends.find((entry) => entry.backendId === backendSelection.selectedBackend)
      ?.installedDriverVersion || NOT_AVAILABLE,
  ];
  if (outputPath) {
    args.push("--output", outputPath);
  }

  const probe = runPythonJsonScript(PYTHON_PROBE_SCRIPT, args, {
    pythonExecutable,
    env,
    cwd: PROJECT_ROOT,
  });

  if (!probe.ok) {
    return {
      backendStatus: OVERALL_RUNTIME_STATUSES.BACKEND_OR_SD15_QUALIFICATION_BLOCKED,
      gpuRuntimeVisible: false,
      blockers: ["INTEL_RUNTIME_INITIALIZATION_FAILED"],
      pythonBridgeError: probe.error,
      pythonExecutable: probe.pythonExecutable,
      stdout: probe.stdout || "",
      stderr: probe.stderr || "",
    };
  }

  return probe.result;
}

module.exports = {
  PYTORCH_WINDOWS_MIN_DRIVER,
  compareVersionStrings,
  selectIntelBackend,
  probeSelectedIntelBackend,
};
