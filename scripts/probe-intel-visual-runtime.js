"use strict";

const fs = require("fs");
const path = require("path");
const {
  collectHostInspection,
  resolveVisualRuntimePython,
  selectIntelBackend,
  probeSelectedIntelBackend,
} = require("../lib/yimma-visual-runtime");

const PROJECT_ROOT = path.resolve(__dirname, "..");
const DATA_ROOT = path.join(PROJECT_ROOT, "data", "local-visual-runtime");
const HOST_REPORT_PATH = path.join(DATA_ROOT, "hardware_capability_report_v2.json");
const PROBE_REPORT_PATH = path.join(DATA_ROOT, "intel_backend_probe_v1.json");

function ensureDirectory(dirPath) {
  fs.mkdirSync(dirPath, { recursive: true });
}

function writeJson(filePath, value) {
  ensureDirectory(path.dirname(filePath));
  fs.writeFileSync(filePath, `${JSON.stringify(value, null, 2)}\n`, "utf8");
}

function runIntelVisualRuntimeProbe() {
  const hostInspection = collectHostInspection();
  writeJson(HOST_REPORT_PATH, hostInspection);

  const backendSelection = selectIntelBackend(hostInspection);
  const pythonExecutable = resolveVisualRuntimePython();
  const probe = probeSelectedIntelBackend({
    backendSelection,
    pythonExecutable,
    outputPath: PROBE_REPORT_PATH,
  });

  const report = {
    hostInspection,
    backendSelection,
    probe,
  };
  writeJson(PROBE_REPORT_PATH, report);
  return report;
}

if (require.main === module) {
  const report = runIntelVisualRuntimeProbe();
  console.log(
    JSON.stringify(
      {
        selectedBackend: report.backendSelection.selectedBackend,
        gpuRuntimeVisible: report.probe.gpuRuntimeVisible,
        blockers: report.probe.blockers || [],
      },
      null,
      2
    )
  );
}

module.exports = {
  HOST_REPORT_PATH,
  PROBE_REPORT_PATH,
  runIntelVisualRuntimeProbe,
};
