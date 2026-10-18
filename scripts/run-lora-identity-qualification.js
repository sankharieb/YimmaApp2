"use strict";

const fs = require("fs");
const path = require("path");
const { spawnSync } = require("child_process");
const qualification = require("../lib/yimma-visual-runtime/loraIdentityQualification");

const ROOT = path.resolve(__dirname, "..");
const CONTROL = path.join(ROOT, "data", "local-visual-runtime", "control-probe");
const IDENTITY_LORA = path.join(ROOT, "data", "local-visual-runtime", "identity-lora");
const PYTHON = path.join(ROOT, ".venv-yimma-control-probe", "Scripts", "python.exe");

function write(file, value) { fs.mkdirSync(path.dirname(file), { recursive: true }); fs.writeFileSync(file, `${JSON.stringify(value, null, 2)}\n`); }
function inspectRuntime() {
  const code = [
    "import json, diffusers, torch",
    "from diffusers import StableDiffusionPipeline",
    "names=['load_lora_weights','unload_lora_weights','fuse_lora','unfuse_lora','set_adapters']",
    "print(json.dumps({'pythonVersion':__import__('sys').version.split()[0],'diffusersVersion':diffusers.__version__,'torchVersion':torch.__version__,'xpuAvailable':bool(hasattr(torch,'xpu') and torch.xpu.is_available()),'pipelineClass':'StableDiffusionPipeline','methods':{n:hasattr(StableDiffusionPipeline,n) for n in names},'peftAvailable':__import__('importlib').util.find_spec('peft') is not None,'fp16Supported':hasattr(torch,'float16')}))",
  ].join("; ");
  const child = spawnSync(PYTHON, ["-c", code], { cwd: ROOT, encoding: "utf8", shell: false });
  if (child.status !== 0) throw new Error(`LORA_RUNTIME_INVENTORY_FAILED:${(child.stderr || child.stdout || "unknown").trim()}`);
  const inspected = JSON.parse(child.stdout.trim());
  return {
    contractName: "LoraRuntimeCapabilityInventory", schemaVersion: "1.0.0", runtimeProfile: "intel_arc_shared_memory",
    ...inspected,
    adapterWeighting: inspected.methods.set_adapters ? "SUPPORTED_BY_INSTALLED_CLASS" : "UNSUPPORTED",
    sd15Compatibility: inspected.methods.load_lora_weights ? "SUPPORTED_BY_INSTALLED_CLASS" : "UNSUPPORTED",
    overallStatus: inspected.methods.load_lora_weights && inspected.xpuAvailable ? "SUPPORTED" : "PARTIAL",
    inspectedWithoutModelLoad: true,
  };
}

function run() {
  const inventory = inspectRuntime();
  write(path.join(IDENTITY_LORA, "lora_runtime_capability_inventory_v1.json"), inventory);
  const retirement = { contractName: "IdentityMechanismRetirement", schemaVersion: "1.0.0", ...qualification.RETIRED_IP_ADAPTER, historicalEvidencePath: path.join(CONTROL, "ip_adapter_fidelity_calibration_result_v1.json") };
  write(path.join(IDENTITY_LORA, "ip_adapter_retirement_v1.json"), retirement);
  const sourceReview = {
    contractName: "LoraSourceReview", schemaVersion: "1.0.0", sourceReviewStatus: "REJECTED_NO_QUALIFIED_SOURCE",
    repository: null, publisher: null, revision: null, license: null, weightFilename: null, weightHash: null, fileSizeBytes: null,
    baseModelFamily: "stable-diffusion-v1-5", expectedTriggerRequirements: null, expectedAdapterScale: null,
    modelCardEvidence: "Source audit found only candidates with unresolved/custom licenses, copyrighted-character subjects, or non-identity purposes. None satisfy the pretrained generic identity source gate.",
    diffusersCompatibility: "UNRESOLVED_NOT_DOWNLOADED", xpuCompatibility: "UNRESOLVED_NOT_DOWNLOADED", localInferencePermission: false, licenseResolved: false, identityPurpose: false,
    sourceCandidatesReviewed: [
      { repository: "jusungprk/char-girltoken-lora-v1", result: "REJECTED", reason: "license_other_not_resolved_for_this_use" },
      { repository: "Rodrogon/BANG-character-lora-1.5", result: "REJECTED", reason: "license_unknown_and_copyrighted_subject_context" },
    ],
  };
  const sourceGate = qualification.validateSourceReview(sourceReview);
  write(path.join(IDENTITY_LORA, "lora_source_review_v1.json"), sourceReview);
  const result = {
    contractName: "LoraIdentityQualificationResult", schemaVersion: "1.0.0", diagnosticId: "lora_identity_6_4j_2",
    ipAdapterRetirement: retirement, capabilityInventoryPath: path.join(IDENTITY_LORA, "lora_runtime_capability_inventory_v1.json"), sourceReviewPath: path.join(IDENTITY_LORA, "lora_source_review_v1.json"),
    sourceGate, gate0: { status: "NOT_RUN", reason: sourceGate.blocker }, gate1: { status: "NOT_RUN", reason: "GATE_0_NOT_PASSED" }, gate2: { status: "NOT_RUN", reason: "GATE_1_NOT_PASSED" },
    structuralControlEnabled: false, yimmaAssetsUsed: false, learnerAssetsUsed: false, candidate5GenerationEnabled: false, productionExecutionEnabled: false, scene3ExecutionEnabled: false, cloudInferenceCalls: 0, paidProviderCalls: 0, realLocalGenerationCount: 0,
    finalStatus: qualification.decideFinalStatus({ sourcePass: sourceGate.pass, gate0Pass: false, gate1Pass: false, humanReview: { identityHumanReviewStatus: "NOT_RUN", traitReview: {} } }),
    blocker: sourceGate.blocker, stopConfirmation: "No LoRA weights were downloaded, loaded, or inferred because the pretrained source/license gate failed.",
  };
  qualification.assertGateOrder({ sourcePass: sourceGate.pass, gate0Pass: false, gate1Pass: false, gate2Status: "NOT_RUN" });
  write(path.join(IDENTITY_LORA, "lora_identity_qualification_result_v1.json"), result);
  console.log(JSON.stringify(result, null, 2));
  return result;
}
if (require.main === module) { try { run(); } catch (error) { console.error(error.stack || error.message); process.exit(1); } }
module.exports = { run, inspectRuntime };
