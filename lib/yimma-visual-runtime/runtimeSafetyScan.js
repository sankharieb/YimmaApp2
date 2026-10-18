"use strict";

const fs = require("fs");
const path = require("path");

const PROJECT_ROOT = path.resolve(__dirname, "..", "..");

const BLOCKED_LITERALS = [
  "candidate_v5",
  "openai",
  "replicate",
  "leonardo",
  "stability api",
  "api_key",
  "productionexecutionenabled = true",
  "scene3executionenabled = true",
];

function scanRuntimeSafety() {
  const roots = [
    path.join(PROJECT_ROOT, "lib", "yimma-visual-runtime"),
    path.join(PROJECT_ROOT, "python", "local-visual-runtime"),
    path.join(PROJECT_ROOT, "scripts", "qualify-sd15-local-executor.js"),
    path.join(PROJECT_ROOT, "scripts", "probe-intel-visual-runtime.js"),
  ];

  const findings = [];

  function scanFile(filePath) {
    if (!fs.existsSync(filePath)) {
      return;
    }
    const stat = fs.statSync(filePath);
    if (stat.isDirectory()) {
      for (const entry of fs.readdirSync(filePath)) {
        scanFile(path.join(filePath, entry));
      }
      return;
    }
    if (path.basename(filePath) === "runtimeSafetyScan.js") {
      return;
    }
    const source = fs.readFileSync(filePath, "utf8").toLowerCase();
    for (const literal of BLOCKED_LITERALS) {
      if (source.includes(literal)) {
        findings.push({
          filePath,
          literal,
        });
      }
    }
  }

  for (const root of roots) {
    scanFile(root);
  }

  return {
    pass: findings.length === 0,
    findings,
  };
}

module.exports = {
  scanRuntimeSafety,
};
