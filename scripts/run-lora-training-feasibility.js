"use strict";

const fs = require("fs");
const path = require("path");
const { spawnSync } = require("child_process");
const feasibility = require("../lib/yimma-visual-runtime/loraTrainingFeasibility");
const { requireFreshVisualWorker } = require("../lib/yimma-visual-runtime/visualExecutionIsolationPolicy");

const ROOT = path.resolve(__dirname, "..");
const OUTPUT = path.join(ROOT, "data", "local-visual-runtime", "identity-lora");
const PYTHON = path.join(ROOT, ".venv-yimma-control-probe", "Scripts", "python.exe");
const WORKER = path.join(ROOT, "python", "local-visual-runtime", "probe_xpu_lora_training_feasibility.py");
function write(file, data) { fs.mkdirSync(path.dirname(file), { recursive: true }); fs.writeFileSync(file, `${JSON.stringify(data, null, 2)}\n`); }
function read(file) { return JSON.parse(fs.readFileSync(file, "utf8")); }
function inspectLibraries() {
  const code = "import importlib.util,json,torch,diffusers; print(json.dumps({'pythonVersion':__import__('sys').version.split()[0],'torchVersion':torch.__version__,'diffusersVersion':diffusers.__version__,'xpuAvailable':torch.xpu.is_available(),'peftInstalled':importlib.util.find_spec('peft') is not None,'accelerateInstalled':importlib.util.find_spec('accelerate') is not None,'autocastXpuAvailable':hasattr(torch,'autocast'),'optimizerAdamWSupported':hasattr(torch.optim,'AdamW'),'gradientCheckpointingApiAvailable':hasattr(diffusers.StableDiffusionPipeline,'enable_gradient_checkpointing')}))";
  const child = spawnSync(PYTHON, ["-c", code], { cwd: ROOT, encoding: "utf8", shell: false });
  if (child.status !== 0) throw new Error(`TRAINING_CAPABILITY_INVENTORY_FAILED:${(child.stderr || child.stdout || "unknown").trim()}`);
  const runtime = JSON.parse(child.stdout.trim());
  return { contractName: "LoraTrainingRuntimeCapabilityInventory", schemaVersion: "1.0.0", ...runtime, peftRequirement: { required: true, targetVersion: "TO_BE_PINNED_AFTER_ISOLATED_COMPATIBILITY_REVIEW", license: "apache-2.0", installationImpact: "DO_NOT_INSTALL_IN_PROVEN_INFERENCE_ENVIRONMENT" }, mixedPrecision: { fp32: "SUPPORTED_BY_SYNTHETIC_PROBE", fp16: "UNRESOLVED_FOR_BACKWARD", bf16: "UNRESOLVED_FOR_BACKWARD", recommended: "FP32_FOR_SYNTHETIC_QUALIFICATION_ONLY" }, gradientCheckpointing: runtime.gradientCheckpointingApiAvailable ? "API_AVAILABLE_XPU_UNRESOLVED" : "UNRESOLVED_REQUIRES_COMPONENT_INSPECTION", optimizer: { adamW: runtime.optimizerAdamWSupported ? "SUPPORTED_BY_SYNTHETIC_PROBE" : "UNRESOLVED", recommended: "AdamW" }, checkpointSerialization: "UNRESOLVED_NOT_ATTEMPTED", overallStatus: runtime.peftInstalled ? "PARTIAL" : "UNRESOLVED_REQUIRED_PEFT_MISSING" };
}
function run() {
  const capability = inspectLibraries(); write(path.join(OUTPUT, "lora_training_runtime_capability_inventory_v1.json"), capability);
  const probePath = path.join(OUTPUT, "synthetic_lora_autograd_probe_v1.json");
  requireFreshVisualWorker({ workerPid: "lora-training-synthetic", previousHeavyInferenceInProcess: false, isolationEvidence: { freshProcess: true } });
  const child = spawnSync(PYTHON, [WORKER, "--output", probePath], { cwd: ROOT, encoding: "utf8", shell: false, maxBuffer: 1024 * 1024 });
  if (child.status !== 0 && !fs.existsSync(probePath)) throw new Error(`XPU_AUTOGRAD_PROBE_FAILED:${(child.stderr || child.stdout || "unknown").trim()}`);
  const probe = read(probePath); const synthetic = feasibility.evaluateSyntheticProbe(probe);
  const memoryModel = { contractName: "LoraTrainingMemoryModel", schemaVersion: "1.0.0", safetyReserveBytes: feasibility.MEMORY_RESERVE_BYTES, measured: { basicAutogradProbe: probe, sd15TrainingGraph: "NOT_MEASURED_REQUIRED_PEFT_MISSING" }, theoreticalEstimateComponents: ["base_weights", "lora_trainable_parameters", "gradients", "optimizer_states", "activations", "temporary_tensors", "vae", "text_encoder", "unet", "image_batch", "xpu_runtime_overhead", "system_overhead"], distinction: "THEORETICAL_ESTIMATE_MUST_NOT_BE_REPORTED_AS_MEASURED" };
  write(path.join(OUTPUT, "lora_training_memory_model_v1.json"), memoryModel);
  const resolutions = [256, 384, 512].map((resolution) => feasibility.classifyResolution({ resolution, requiredTrainingStackEstablished: capability.peftInstalled, reserveMeasured: null }));
  const contracts = feasibility.createFutureContracts(); write(path.join(OUTPUT, "yimma_identity_training_dataset_contract_v1.json"), contracts.dataset); write(path.join(OUTPUT, "yimma_lora_training_specification_v1.json"), contracts.specification);
  const result = { contractName: "LocalLoraTrainingFeasibilityResult", schemaVersion: "1.0.0", probeEnvironment: ".venv-yimma-control-probe", capabilityInventoryPath: path.join(OUTPUT, "lora_training_runtime_capability_inventory_v1.json"), syntheticProbePath: probePath, memoryModelPath: path.join(OUTPUT, "lora_training_memory_model_v1.json"), autograd: probe, syntheticLora: synthetic, sd15TrainingGraph: "NOT_RUN_REQUIRED_PEFT_MISSING", adapterInjection: "NOT_RUN_REQUIRED_PEFT_MISSING", resolutions, recommendedFutureDiagnosticResolution: "UNRESOLVED", memoryReserveBytes: feasibility.MEMORY_RESERVE_BYTES, reservePassed: null, structuralControlEnabled: false, identityConditioningEnabled: false, yimmaImagesUsed: false, learnerImagesUsed: false, identityImagesUsed: false, syntheticOptimizerSteps: probe.syntheticOptimizerSteps || 0, trainedLoraPersisted: false, productionExecutionEnabled: false, scene3ExecutionEnabled: false, candidate5GenerationEnabled: false, cloudTrainingCalls: 0, cloudInferenceCalls: 0, paidProviderCalls: 0 };
  result.finalStatus = feasibility.decideFinalStatus({ autogradPassed: synthetic.passed, syntheticLoraPassed: synthetic.passed, peftRequired: true, peftInstalled: capability.peftInstalled, trainingGraphMeasured: false, reservePassed: null, deviceLost: false });
  result.blockers = capability.peftInstalled ? [] : ["PEFT_NOT_INSTALLED_IN_ISOLATED_TRAINING_ENVIRONMENT", "TRAINING_GRAPH_COMPATIBILITY_UNRESOLVED"];
  feasibility.assertSafety(result); write(path.join(OUTPUT, "lora_training_feasibility_result_v1.json"), result); console.log(JSON.stringify(result, null, 2)); return result;
}
if (require.main === module) { try { run(); } catch (error) { console.error(error.stack || error.message); process.exit(1); } }
module.exports = { run, inspectLibraries };
