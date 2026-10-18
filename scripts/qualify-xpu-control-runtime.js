"use strict";
const fs = require("fs");
const path = require("path");
const { spawnSync } = require("child_process");
const { classifyXpuProbe, createSd15XpuControlNetAdapter, XPU_STATUS } = require("../lib/yimma-visual-runtime/xpuControlNetProbe");
const ROOT = path.resolve(__dirname, "..");
const PROBE_PYTHON = path.join(ROOT, ".venv-yimma-control-probe", "Scripts", "python.exe");
const OUTPUT = path.join(ROOT, "data", "local-visual-runtime", "control-probe");
const XPU = path.join(OUTPUT, "xpu_runtime_probe_v1.json");
const CONTROLNET_LOAD = path.join(OUTPUT, "controlnet_load_only_v1.json");
const COMBINED_LOAD = path.join(OUTPUT, "combined_base_controlnet_probe_v1.json");
const SOURCE = path.join(OUTPUT, "openpose_controlnet_source_review_v1.json");
const BASE_SOURCE = path.join(OUTPUT, "sd15_xpu_base_source_review_v1.json");
const DECISION = path.join(OUTPUT, "local_pose_control_strategy_decision_v1.json");
const REQUIREMENTS = path.join(ROOT, "requirements", "local-control-probe.txt");
const RESERVE_BYTES = 536870912;
const CONTROLNET_SOURCE = Object.freeze({ modelId: "lllyasviel/control_v11p_sd15_openpose", revision: "9ae9f970358db89e211b87c915f9535c6686d5ba", shortRevision: "9ae9f97", license: "openrail", localEvaluationPermission: "PERMITTED_SUBJECT_TO_CREATIVEML_OPENRAIL_M", baseModel: "stable-diffusion-v1-5/stable-diffusion-v1-5", architecture: "diffusers.ControlNetModel", requiredDiffusersClass: "diffusers.ControlNetModel", expectedWeightFormat: "safetensors", expectedBytes: 723000000, provenanceStatus: "RESOLVED_PINNED" });
const BASE_SOURCE_RECORD = Object.freeze({ modelId: "stable-diffusion-v1-5/stable-diffusion-v1-5", revision: "5e14c8996e0892d2d78c53436e7f02a57f186a7c", license: "creativeml-openrail-m", localEvaluationPermission: "PERMITTED_SUBJECT_TO_CREATIVEML_OPENRAIL_M", architecture: "diffusers.StableDiffusionControlNetPipeline SD1.5 base input", expectedWeightFormat: "safetensors", provenanceStatus: "RESOLVED_PINNED" });
function write(file, value) { fs.mkdirSync(path.dirname(file), { recursive: true }); fs.writeFileSync(file, `${JSON.stringify(value, null, 2)}\n`); }
function readIfPresent(file) { return fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, "utf8")) : null; }
function combinedPasses(combined) { return combined?.status === "PASS" && combined.pipelineConstruction === "PASS" && combined.afterCombinedXpuLoad?.availableRamBytes >= RESERVE_BYTES; }
function buildDecision(xpu, controlnetLoad = readIfPresent(CONTROLNET_LOAD), combined = readIfPresent(COMBINED_LOAD), persist = true) {
  if (persist) { write(SOURCE, CONTROLNET_SOURCE); write(BASE_SOURCE, BASE_SOURCE_RECORD); }
  const classification = classifyXpuProbe(xpu); const adapter = createSd15XpuControlNetAdapter(xpu);
  const qualified = classification === XPU_STATUS.QUALIFIED && controlnetLoad?.status === "PASS" && combinedPasses(combined);
  const blockers = [];
  if (classification !== XPU_STATUS.QUALIFIED) blockers.push(classification);
  if (controlnetLoad?.status !== "PASS") blockers.push("CONTROLNET_LOAD_ONLY_NOT_QUALIFIED");
  if (!combined) blockers.push("COMBINED_BASE_CONTROLNET_PROBE_NOT_COMPLETED");
  else if (combined.status !== "PASS") blockers.push("COMBINED_BASE_CONTROLNET_PROBE_FAILED", combined.error || "UNKNOWN_COMBINED_FAILURE");
  else if (combined.afterCombinedXpuLoad.availableRamBytes < RESERVE_BYTES) blockers.push("XPU_CONTROLNET_MEMORY_BLOCKED");
  const finalStatus = qualified ? "XPU_CONTROLNET_EXECUTION_PATH_QUALIFIED" : "NO_LOCAL_POSE_CONTROL_EXECUTOR_QUALIFIED";
  const decision = { contractName: "LocalPoseControlStrategyDecision", schemaVersion: "1.0.0", finalStatus, xpuClassification: classification, reserveBytes: RESERVE_BYTES, source: CONTROLNET_SOURCE, baseSource: BASE_SOURCE_RECORD, xpuProbe: xpu, controlnetLoadOnly: controlnetLoad, combinedBaseControlnetLoad: combined, adapterId: adapter.adapterId, adapterQualification: qualified ? "QUALIFIED_FOR_FUTURE_GENERIC_AB_PROOF_ONLY" : "NOT_QUALIFIED", options: { OPTION_A_PARTIAL_LOCAL_CONTROL: { recommended: !qualified, executableChannels: ["ENTITY_REGION", "ATTENTION", "CONTACT_MAP"], deferredChannels: ["POSE", "DEPTH"] }, OPTION_B_REMOTE_PIXEL_EXECUTOR: { recommended: false, note: "Decision deferred; architecture remains provider-neutral." }, OPTION_C_HARDWARE_UPGRADE: { recommended: false, note: "Decision deferred." } }, identityStatus: "OUT_OF_SCOPE_6_4I_3", identityConditioningEnabled: false, productionExecutionEnabled: false, scene3ExecutionEnabled: false, candidate5GenerationEnabled: false, candidate5Exists: false, approvedProductionFrameCreated: false, cloudInferenceCalls: 0, paidProviderCalls: 0, localInferenceCalls: 0, blockers, recommendation: qualified ? "Run only the next generic two-image structural A/B proof. Identity and production remain out of scope." : "Stop local POSE/DEPTH executor diagnostics. Use partial local control and preserve POSE/DEPTH as deferred executor capabilities." };
  if (persist) write(DECISION, decision); return decision;
}
function run() { const probeScript = path.join(ROOT, "python", "local-visual-runtime", "probe_xpu_controlnet_runtime.py"); const result = spawnSync(PROBE_PYTHON, [probeScript, "--output", XPU], { cwd: ROOT, encoding: "utf8", shell: false }); if (result.status !== 0) throw new Error(`XPU_PROBE_FAILED:${result.stderr || result.error?.message || "unknown"}`); return buildDecision(readIfPresent(XPU)); }
if (require.main === module) { try { console.log(JSON.stringify(run(), null, 2)); } catch (error) { console.error(error.stack || error.message); process.exit(1); } }
module.exports = { run, buildDecision, combinedPasses, XPU, CONTROLNET_LOAD, COMBINED_LOAD, SOURCE, BASE_SOURCE, DECISION, REQUIREMENTS, RESERVE_BYTES, CONTROLNET_SOURCE, BASE_SOURCE_RECORD };
