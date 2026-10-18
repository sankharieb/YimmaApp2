"use strict";

const crypto = require("crypto");
const fs = require("fs");
const path = require("path");
const { spawnSync } = require("child_process");
const graph = require("../lib/yimma-visual-runtime/loraTrainingGraphQualification");
const { requireFreshVisualWorker } = require("../lib/yimma-visual-runtime/visualExecutionIsolationPolicy");

const ROOT = path.resolve(__dirname, ".."); const OUTPUT = path.join(ROOT, "data", "local-visual-runtime", "identity-lora");
const TARGET = path.join(ROOT, ".venv-yimma-lora-training-probe"); const SOURCE = path.join(ROOT, ".venv-yimma-control-probe");
const PYTHON = path.join(TARGET, "Scripts", "python.exe"); const WORKER = path.join(ROOT, "python", "local-visual-runtime", "probe_xpu_sd15_lora_training_graph.py");
const BASE = path.join(ROOT, "data", "local-visual-runtime", "model-cache", "xpu-control-probe", "sd15-base-5e14c899", "models--stable-diffusion-v1-5--stable-diffusion-v1-5", "snapshots", "5e14c8996e0892d2d78c53436e7f02a57f186a7c");
function write(file, value) { fs.mkdirSync(path.dirname(file), { recursive: true }); fs.writeFileSync(file, `${JSON.stringify(value, null, 2)}\n`); }
function sha(file) { return crypto.createHash("sha256").update(fs.readFileSync(file)).digest("hex"); }
function run() {
  const before = { visual: sha(path.join(OUTPUT, "environment-manifests", "yimma-visual-pre-v1.txt")), control: sha(path.join(OUTPUT, "environment-manifests", "yimma-control-probe-pre-v1.txt")) };
  const resultPath = path.join(OUTPUT, "sd15_lora_training_graph_probe_v1.json"); requireFreshVisualWorker({ workerPid: "sd15-lora-training-graph", previousHeavyInferenceInProcess: false, isolationEvidence: { freshProcess: true } });
  const env = { ...process.env, PATH: `${path.join(SOURCE, "Scripts")};${path.join(SOURCE, "Library", "bin")};${path.join(SOURCE, "Lib", "site-packages", "torch", "lib")};${process.env.PATH}` };
  const child = spawnSync(PYTHON, [WORKER, "--base-path", BASE, "--output", resultPath], { cwd: ROOT, encoding: "utf8", shell: false, env, maxBuffer: 5 * 1024 * 1024 });
  if (!fs.existsSync(resultPath)) throw new Error(`TRAINING_GRAPH_PROBE_RESULT_MISSING:${child.stderr || child.stdout || "unknown"}`);
  const probe = JSON.parse(fs.readFileSync(resultPath, "utf8")); graph.assertGraphSafety({ ...probe, memoryReserveBytes: 536870912 });
  const classified = graph.classifyGraphProbe(probe); const resolution = [{ resolution: 256, status: probe.status === "PASS" ? "POTENTIALLY_FEASIBLE" : "NOT_FEASIBLE" }, ...graph.classifyHigherResolutions({ probe256Passed: probe.status === "PASS", reservePassed: probe.reservePassed })];
  const decision = { contractName: "IdentityTrainingStrategyDecision", schemaVersion: "2.0.0", localTrainingStatus: classified.status, optionAExternalGpuTraining: { pros: ["stronger training capacity", "preserves local inference qualification"], cons: ["external infrastructure"], dataOwnership: "YIMMA_CONTROLLED", adapterOwnership: "YIMMA_CONTROLLED" }, optionBReferenceImageSynthesis: { pros: ["bounded", "no training infrastructure"], cons: ["identity fidelity uncertain"], oneSprintTestPlan: "qualify direct reference conditioning only" }, optionCHardwareUpgrade: { pros: ["local ownership"], cons: ["capital cost and qualification time"] }, recommendation: classified.status === "LOCAL_LORA_TRAINING_FEASIBLE" ? "LOCAL_PATH_QUALIFIED_FOR_BOUNDED_FUTURE_DIAGNOSTIC" : "REFERENCE_IMAGE_SYNTHESIS_FIRST" };
  const output = { contractName: "LocalLoraTrainingGraphQualification", schemaVersion: "1.0.0", probePath: resultPath, probe, classification: classified, resolution, productionExecutionEnabled: false, scene3ExecutionEnabled: false, candidate5GenerationEnabled: false, identityConditioningEnabled: false, cloudTrainingCalls: 0, cloudInferenceCalls: 0, paidProviderCalls: 0, provenInferenceEnvironmentsUnchanged: before.visual === sha(path.join(OUTPUT, "environment-manifests", "yimma-visual-pre-v1.txt")) && before.control === sha(path.join(OUTPUT, "environment-manifests", "yimma-control-probe-pre-v1.txt")), finalStatus: classified.status };
  if (classified.status !== "LOCAL_LORA_TRAINING_FEASIBLE") { write(path.join(OUTPUT, "identity_training_strategy_decision_v2.json"), decision); output.strategyDecisionPath = path.join(OUTPUT, "identity_training_strategy_decision_v2.json"); }
  write(path.join(OUTPUT, "lora_training_graph_qualification_result_v1.json"), output); console.log(JSON.stringify(output, null, 2)); return output;
}
if (require.main === module) { try { run(); } catch (error) { console.error(error.stack || error.message); process.exit(1); } }
module.exports = { run };
