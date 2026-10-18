"use strict";

const assert = require("assert");
const {
  createLaunchConfigurationFingerprint,
  createEnvironmentFingerprint,
  configurationDiff,
  classifyBoundaryResult,
  classifyLaunchConclusion,
  validateEvidenceIndex,
  createControlledDeltaResult,
  classifySemanticEquivalence,
  createHistoricalFailureDisposition,
} = require("../../lib/yimma-visual-runtime");

function config() {
  return {
    entrypoint: "entry", parentRuntime: "node", pythonExecutable: "python", pythonVersion: "3.12", workingDirectory: "root",
    environment: { PATH: "a", TEST: "b" }, modelPackagePath: "model", modelRevision: "revision", pipelineClass: "pipeline",
    loaderConfiguration: { compile: false }, deviceConfiguration: { device: "GPU" }, compileConfiguration: { method: "compile" },
    launchMethod: "spawn", subprocessConfiguration: { shell: false }, runtimeVersions: { openvino: "x" },
  };
}

function run() {
  const first = createLaunchConfigurationFingerprint(config());
  const second = createLaunchConfigurationFingerprint(config());
  assert.strictEqual(first.fingerprintId, second.fingerprintId);
  assert.strictEqual(first.fingerprintId, createLaunchConfigurationFingerprint({ ...config(), pid: 123, timestamp: "volatile" }).fingerprintId);
  assert(!JSON.stringify(first).includes("PID"));
  assert.deepStrictEqual(createEnvironmentFingerprint({ B: "2", A: "1" }).keys, ["A", "B"]);
  const diff = configurationDiff({ field: "a" }, { field: "b" }, ["field"]);
  assert.strictEqual(diff[0].differenceConfirmed, true);
  assert.strictEqual(classifyBoundaryResult({ permissionError: { code: "EPERM" }, pythonStarted: false }), "SPAWN_EPERM");
  assert.strictEqual(classifyBoundaryResult({ pythonStarted: true, openvinoImported: true, gpuVisible: true, pipelineCompiled: true }), "COMPILE_ONLY_COMPLETED");
  assert.strictEqual(classifyLaunchConclusion({ originalReproduced: false, causalDelta: null }), "ORIGINAL_LAUNCH_FAILURE_NOT_REPRODUCED");
  assert.strictEqual(classifyLaunchConclusion({ originalReproduced: true, causalDelta: null }), "ORIGINAL_LAUNCH_FAILURE_REPRODUCED_BUT_UNRESOLVED");
  assert.strictEqual(classifyLaunchConclusion({ originalReproduced: true, causalDelta: "cwd" }), "ORIGINAL_LAUNCH_FAILURE_ROOT_CAUSE_IDENTIFIED");
  assert.strictEqual(validateEvidenceIndex({ evidence: [{ id: "one", path: "present" }] }, (filePath) => filePath === "present").valid, true);
  assert.strictEqual(validateEvidenceIndex({ evidence: [{ id: "one", path: "missing" }] }, () => false).valid, false);
  const delta = createControlledDeltaResult({ baselineFingerprint: "base", changedField: "cwd", originalValue: "a", testValue: "b", outcome: "PASS", pipelineConstructed: true, pipelineCompiled: true, processExit: 0, lastCheckpoint: "DONE" });
  assert.strictEqual(delta.changedField, "cwd");
  assert.strictEqual(classifySemanticEquivalence([{ field: "compileConfiguration", differenceConfirmed: true }]), "SEMANTICALLY_DIFFERENT");
  assert.strictEqual(createHistoricalFailureDisposition({ finalStatus: "ORIGINAL_LAUNCH_FAILURE_NOT_REPRODUCED", source: "test" }).historicalStatus, "STALE_NON_REPRODUCIBLE_FAILURE_EVIDENCE");
  console.log("Launch reproduction tests PASS");
}

if (require.main === module) run();
module.exports = { run };
