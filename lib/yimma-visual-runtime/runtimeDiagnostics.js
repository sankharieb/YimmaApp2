"use strict";

const fs = require("fs");
const os = require("os");
const path = require("path");
const { spawnSync } = require("child_process");
const { NOT_AVAILABLE } = require("./localExecutorCapability");

const CODEX_BUNDLED_PYTHON = path.join(
  os.homedir(),
  ".cache",
  "codex-runtimes",
  "codex-primary-runtime",
  "dependencies",
  "python",
  "python.exe"
);

function safeParseJson(text) {
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
}

function normalizeText(value) {
  return typeof value === "string" ? value.trim() : "";
}

function runCommand(command, args, options = {}) {
  return spawnSync(command, args, {
    encoding: "utf8",
    shell: false,
    ...options,
  });
}

function detectPythonInstallations() {
  const candidates = [
    process.env.YIMMA_PYTHON_PATH,
    process.env.PYTHON,
    process.env.PYTHONHOME ? path.join(process.env.PYTHONHOME, "python.exe") : null,
    CODEX_BUNDLED_PYTHON,
  ].filter(Boolean);

  const found = [];
  for (const candidate of candidates) {
    if (fs.existsSync(candidate) && !found.includes(candidate)) {
      found.push(candidate);
    }
  }

  return found;
}

function detectPythonExecutable() {
  return detectPythonInstallations()[0] || null;
}

function runPythonProbe(pythonExecutable) {
  if (!pythonExecutable) {
    return {
      pythonVersion: NOT_AVAILABLE,
      moduleAvailability: {},
      backendAvailability: [],
      xpuVisibility: NOT_AVAILABLE,
      pipVersion: NOT_AVAILABLE,
      probeSource: "python_unavailable",
    };
  }

  const script = [
    "import importlib.util, json, subprocess, sys",
    "mods=['torch','openvino','onnxruntime','diffusers','transformers','intel_extension_for_pytorch','optimum','optimum.intel']",
    "availability={m:(importlib.util.find_spec(m) is not None) for m in mods}",
    "backends=[]",
    "backends.extend(['pytorch'] if availability['torch'] else [])",
    "backends.extend(['openvino'] if availability['openvino'] else [])",
    "backends.extend(['onnxruntime'] if availability['onnxruntime'] else [])",
    "pip_version='NOT_AVAILABLE'",
    "try:",
    "  pip_version=subprocess.check_output([sys.executable,'-m','pip','--version'], text=True).strip()",
    "except Exception:",
    "  pip_version='NOT_AVAILABLE'",
    "print(json.dumps({'pythonVersion':sys.version,'moduleAvailability':availability,'backendAvailability':backends,'xpuVisibility':'NOT_AVAILABLE','pipVersion':pip_version}, indent=2))",
  ].join("\n");

  const result = runCommand(pythonExecutable, ["-c", script]);
  if (result.status !== 0) {
    return {
      pythonVersion: NOT_AVAILABLE,
      moduleAvailability: {},
      backendAvailability: [],
      xpuVisibility: NOT_AVAILABLE,
      pipVersion: NOT_AVAILABLE,
      probeSource: "python_probe_failed",
      probeError: normalizeText(result.stderr) || normalizeText(result.stdout) || "UNKNOWN_ERROR",
    };
  }

  const parsed = safeParseJson(result.stdout);
  if (!parsed) {
    return {
      pythonVersion: NOT_AVAILABLE,
      moduleAvailability: {},
      backendAvailability: [],
      xpuVisibility: NOT_AVAILABLE,
      pipVersion: NOT_AVAILABLE,
      probeSource: "python_probe_unparseable",
      raw: normalizeText(result.stdout),
    };
  }

  return {
    ...parsed,
    probeSource: pythonExecutable,
  };
}

function runDxDiagProbe() {
  const outputPath = path.join(os.tmpdir(), "yimma-local-visual-runtime-dxdiag.txt");
  const result = runCommand("powershell", [
    "-NoProfile",
    "-Command",
    `$out = ${JSON.stringify(outputPath)}; dxdiag /whql:off /t $out | Out-Null`,
  ]);

  if (result.status !== 0 || !fs.existsSync(outputPath)) {
    return {
      gpuName: NOT_AVAILABLE,
      displayMemoryMb: NOT_AVAILABLE,
      dedicatedMemoryMb: NOT_AVAILABLE,
      sharedMemoryMb: NOT_AVAILABLE,
      driverModel: NOT_AVAILABLE,
      driverVersion: NOT_AVAILABLE,
      probeStatus: "dxdiag_unavailable",
    };
  }

  const contents = fs.readFileSync(outputPath, "utf8");
  const lines = contents.split(/\r?\n/u);

  function findFirstValue(prefix) {
    const line = lines.find((entry) => entry.trim().startsWith(prefix));
    if (!line) {
      return NOT_AVAILABLE;
    }
    return line.split(":").slice(1).join(":").trim() || NOT_AVAILABLE;
  }

  return {
    gpuName: findFirstValue("Card name"),
    displayMemoryMb: findFirstValue("Display Memory"),
    dedicatedMemoryMb: findFirstValue("Dedicated Memory"),
    sharedMemoryMb: findFirstValue("Shared Memory"),
    driverModel: findFirstValue("Driver Model"),
    driverVersion: findFirstValue("Driver Version"),
    currentMode: findFirstValue("Current Mode"),
    probeStatus: "dxdiag_success",
  };
}

function getDiskSpaceReport(rootPath) {
  try {
    const stats = fs.statfsSync(rootPath);
    return {
      rootPath,
      availableBytes: Number(stats.bavail) * Number(stats.bsize),
      totalBytes: Number(stats.blocks) * Number(stats.bsize),
      probeStatus: "statfs_success",
    };
  } catch (error) {
    return {
      rootPath,
      availableBytes: NOT_AVAILABLE,
      totalBytes: NOT_AVAILABLE,
      probeStatus: "statfs_failed",
      error: error.message,
    };
  }
}

function detectExistingVirtualEnvironments(projectRoot = process.cwd()) {
  try {
    return fs
      .readdirSync(projectRoot, { withFileTypes: true })
      .filter((entry) => entry.isDirectory() && entry.name.toLowerCase().includes("venv"))
      .map((entry) => path.join(projectRoot, entry.name))
      .sort();
  } catch {
    return [];
  }
}

function collectHostInspection(overrides = {}) {
  const pythonInstallations = detectPythonInstallations();
  const pythonExecutable = pythonInstallations[0] || null;
  const pythonProbe = runPythonProbe(pythonExecutable);
  const dxProbe = runDxDiagProbe();
  const cwdRoot = path.parse(process.cwd()).root;

  return {
    hostInspectionId: "current_local_machine_v2",
    manufacturer: overrides.manufacturer || "Samsung",
    model: overrides.model || "960QHA",
    manufacturerSource: overrides.manufacturer ? "runtime_override" : "user_supplied_context",
    modelSource: overrides.model ? "runtime_override" : "user_supplied_context",
    windowsVersion: `${os.platform()} ${os.release()}`,
    cpuModel: os.cpus()[0]?.model || NOT_AVAILABLE,
    cpuLogicalCores: os.cpus().length,
    totalSystemRamBytes: os.totalmem(),
    availableSystemRamBytes: os.freemem(),
    memoryLoadPercent:
      os.totalmem() > 0 ? Math.round(((os.totalmem() - os.freemem()) / os.totalmem()) * 100) : NOT_AVAILABLE,
    gpuName: dxProbe.gpuName,
    gpuDriverVersion: dxProbe.driverVersion,
    driverModel: dxProbe.driverModel,
    reportedAdapterMemory: {
      displayMemoryMb: dxProbe.displayMemoryMb,
      dedicatedMemoryMb: dxProbe.dedicatedMemoryMb,
      sharedMemoryMb: dxProbe.sharedMemoryMb,
    },
    sharedMemoryArchitecture: true,
    runtimeMeasuredMemory: NOT_AVAILABLE,
    runtimeMeasuredMemoryAvailable: NOT_AVAILABLE,
    pythonInstallations,
    detectedPythonExecutable: pythonExecutable || NOT_AVAILABLE,
    pipVersions: pythonProbe.pipVersion === NOT_AVAILABLE ? [] : [pythonProbe.pipVersion],
    existingVirtualEnvironments: detectExistingVirtualEnvironments(),
    disk: getDiskSpaceReport(cwdRoot),
    currentPathEntries: (process.env.PATH || "")
      .split(path.delimiter)
      .map((entry) => entry.trim())
      .filter(Boolean),
    python: pythonProbe,
    availableLocalRuntimesBackends: [...new Set(pythonProbe.backendAvailability || [])].sort(),
    supportsCuda: false,
    supportsNvidia: false,
    adapterRamAuthority: "UNTRUSTED_FOR_INTEGRATED_GPU",
  };
}

function collectHardwareProfile(overrides = {}) {
  const inspection = collectHostInspection(overrides);
  return {
    hardwareProfileId: inspection.hostInspectionId,
    manufacturer: inspection.manufacturer,
    model: inspection.model,
    manufacturerSource: inspection.manufacturerSource,
    modelSource: inspection.modelSource,
    cpuModel: inspection.cpuModel,
    cpuLogicalCores: inspection.cpuLogicalCores,
    systemRamBytes: inspection.totalSystemRamBytes,
    availableRamBytes: inspection.availableSystemRamBytes,
    memoryLoadPercent: inspection.memoryLoadPercent,
    osPlatform: os.platform(),
    osRelease: os.release(),
    hostname: os.hostname(),
    gpu: {
      gpuName: inspection.gpuName,
      displayMemoryMb: inspection.reportedAdapterMemory.displayMemoryMb,
      dedicatedMemoryMb: inspection.reportedAdapterMemory.dedicatedMemoryMb,
      sharedMemoryMb: inspection.reportedAdapterMemory.sharedMemoryMb,
      driverModel: inspection.driverModel,
      driverVersion: inspection.gpuDriverVersion,
      probeStatus: inspection.gpuName === NOT_AVAILABLE ? "dxdiag_unavailable" : "dxdiag_success",
    },
    python: inspection.python,
    disk: inspection.disk,
    availableLocalRuntimesBackends: inspection.availableLocalRuntimesBackends,
    supportsCuda: false,
    supportsNvidia: false,
    adapterRamAuthority: inspection.adapterRamAuthority,
  };
}

module.exports = {
  NOT_AVAILABLE,
  detectPythonInstallations,
  detectPythonExecutable,
  runPythonProbe,
  runDxDiagProbe,
  getDiskSpaceReport,
  detectExistingVirtualEnvironments,
  collectHostInspection,
  collectHardwareProfile,
};
