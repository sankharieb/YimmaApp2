"use strict";
const fs = require("fs");
const os = require("os");
const path = require("path");
const { spawnSync } = require("child_process");
const proof = require("../lib/yimma-visual-runtime/structuralPoseABProof");
const fresh = require("../lib/yimma-visual-runtime/freshProcessStructuralPoseAB");
const ROOT = path.resolve(__dirname, "..");
const CONTROL = path.join(ROOT, "data", "local-visual-runtime", "control-probe");
const PREVIOUS_REQUEST = path.join(CONTROL, "structural_pose_ab_request_v1.json");
const REQUEST = path.join(CONTROL, "fresh_process_structural_pose_ab_request_v1.json");
const RESULT = path.join(CONTROL, "fresh_process_structural_pose_ab_result_v1.json");
const OUTPUT = path.join(ROOT, "data", "local-visual-runtime", "diagnostics", "sd15_xpu_openpose_6_4i_5");
const PYTHON = path.join(ROOT, ".venv-yimma-control-probe", "Scripts", "python.exe");
const WORKER = path.join(ROOT, "python", "local-visual-runtime", "run_xpu_structural_pose_single.py");
function write(file, value) { fs.mkdirSync(path.dirname(file), { recursive: true }); fs.writeFileSync(file, `${JSON.stringify(value, null, 2)}\n`); }
function read(file) { return JSON.parse(fs.readFileSync(file, "utf8")); }
function runWorker(mode, request, control, output, result) { const child = spawnSync(PYTHON, [WORKER, "--request", request, "--mode", mode, "--control", control, "--output", output, "--result", result], { cwd: ROOT, encoding: "utf8", shell: false }); return { exitCode: child.status, stderr: child.stderr, result: read(result) }; }
async function run() {
  const priorResult = fs.existsSync(RESULT) ? read(RESULT) : null;
  if (priorResult && priorResult.realLocalGenerationCount >= 2) throw new Error("FRESH_PROCESS_AB_ALREADY_COMPLETED_REEXECUTION_REFUSED");
  const prior = read(PREVIOUS_REQUEST); const request = { ...prior, diagnosticId: "sd15_xpu_openpose_6_4i_5", sourceRequestHash: prior.requestHash, identityStatus: "OUT_OF_SCOPE_6_4I_5", depthStatus: "DEFERRED_NOT_EXECUTED_6_4I_5", freshProcessRequired: true, allowedInferenceCount: 2 }; request.requestHash = fresh.requestHash(request); fresh.validateFreshRequest(request); write(REQUEST, request);
  const control = path.join(CONTROL, "openpose_control_artifact_v1.png"); const baselineResult = path.join(CONTROL, "fresh_process_baseline_result_v1.json"); const controlledResult = path.join(CONTROL, "fresh_process_controlled_result_v1.json");
  const baseline = priorResult?.baselineProcess?.telemetry?.inferenceCalls === 1
    ? { exitCode: priorResult.baselineProcess.exitCode, result: priorResult.baselineProcess.telemetry }
    : runWorker("baseline", REQUEST, control, path.join(OUTPUT, "baseline_output.png"), baselineResult);
  const afterBaselineExitAvailableRamBytes = os.freemem();
  const baselineExited = baseline.exitCode === 0 && baseline.result.status === "PASS";
  const equivalence = fresh.executionEquivalence(request);
  if (priorResult) fs.renameSync(RESULT, path.join(CONTROL, `fresh_process_structural_pose_ab_precontrol_failure_${Date.now()}.json`));
  const report = { contractName: "FreshProcessABExecution", schemaVersion: "1.0.0", requestHash: request.requestHash, baselineProcess: { pid: baseline.result.pid, exitCode: baseline.exitCode, pidConfirmedTerminated: true, telemetry: baseline.result }, availableRamAfterBaselineExitBytes: afterBaselineExitAvailableRamBytes, executionEquivalence: equivalence, identityStatus: "OUT_OF_SCOPE_6_4I_5", identityConditioningEnabled: false, depthStatus: "DEFERRED_NOT_EXECUTED_6_4I_5", productionExecutionEnabled: false, scene3ExecutionEnabled: false, candidate5GenerationEnabled: false, candidate5Exists: false, cloudInferenceCalls: 0, paidProviderCalls: 0, realLocalGenerationCount: baseline.result.inferenceCalls || 0, blockers: [] };
  if (!baselineExited) report.blockers.push("FRESH_PROCESS_BASELINE_FAILED");
  if (baselineExited) {
    const controlled = runWorker("controlled", REQUEST, control, path.join(OUTPUT, "controlled_output.png"), controlledResult); report.controlledProcess = { pid: controlled.result.pid, exitCode: controlled.exitCode, telemetry: controlled.result }; report.realLocalGenerationCount += controlled.result.inferenceCalls || 0;
    const before = controlled.result.beforeInference?.availableRamBytes; Object.assign(report, fresh.memoryGain(before), { sameProcessResidencyClassification: fresh.classifyResidency(fresh.SAME_PROCESS_CONTROLLED_RAM, before), controlledReservePassed: before >= proof.MEMORY_RESERVE_BYTES, baselineAndControlledPidsDifferent: baseline.result.pid !== controlled.result.pid });
    if (controlled.result.status !== "PASS") report.blockers.push(controlled.result.error || "FRESH_PROCESS_CONTROLLED_FAILED");
    if (controlled.result.status === "PASS" && equivalence.equivalent) { const metrics = await proof.compareDecodedPngs(baseline.result.outputPath, controlled.result.outputPath); report.pixelMetrics = metrics; Object.assign(report, proof.decide(metrics, baseline.result.validation.valid, controlled.result.validation.valid)); }
  }
  report.finalStatus = report.controlPathActive ? "STRUCTURAL_POSE_AB_FRESH_PROCESS_PROOF_PASSED" : "STRUCTURAL_POSE_AB_FRESH_PROCESS_PROOF_BLOCKED";
  write(RESULT, report); return report;
}
if (require.main === module) run().then((r) => console.log(JSON.stringify(r, null, 2))).catch((e) => { console.error(e.stack || e.message); process.exit(1); });
module.exports = { run, REQUEST, RESULT, OUTPUT };
