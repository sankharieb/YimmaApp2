"use strict";

const fs = require("fs");
const path = require("path");
const { resolveVisualRuntimePython, runPythonJsonScript } = require("../lib/yimma-visual-runtime");
const { createStructuralControlExecutionAdapter, CHANNEL_MAPPING } = require("../lib/yimma-visual-runtime/structuralControlExecutionAdapter");

const ROOT = path.resolve(__dirname, "..");
const OUTPUT = path.join(ROOT, "data", "local-visual-runtime", "control-execution");
const INVENTORY = path.join(OUTPUT, "installed_control_capability_inventory_v1.json");
const MATRIX = path.join(OUTPUT, "control_runtime_support_matrix_v1.json");
const SOURCE_REVIEW = path.join(OUTPUT, "control_model_source_review_v1.json");
const UPGRADE_PLAN = path.join(OUTPUT, "runtime_upgrade_plan_v1.json");
const PLAN = path.join(OUTPUT, "structural_control_execution_plan_v1.json");
const PROBE = path.join(ROOT, "python", "local-visual-runtime", "inspect_openvino_structural_capabilities.py");
const FIXTURES = path.join(ROOT, "data", "local-visual-runtime", "generic_visual_conditioning_fixture_v1.json");
function write(file, value) { fs.mkdirSync(path.dirname(file), { recursive: true }); fs.writeFileSync(file, `${JSON.stringify(value, null, 2)}\n`); }

function buildEvidence(inventory) {
  const controlApi = inventory.capabilities.find((item) => item.id === "ov_stable_diffusion_controlnet_pipeline");
  const inpaintApi = inventory.capabilities.find((item) => item.id === "ov_stable_diffusion_inpaint_pipeline");
  const adapter = createStructuralControlExecutionAdapter({ inventory });
  const supportMatrix = {
    contractName: "ControlRuntimeSupportMatrix", schemaVersion: "1.0.0",
    directOpenVinoControlNet: { status: controlApi.status === "AVAILABLE" ? "SUPPORTED" : "NOT_SUPPORTED", evidence: controlApi },
    diffusersControlNet: { status: "AVAILABLE_NOT_OPENVINO_EXECUTION", evidence: inventory.capabilities.find((item) => item.id === "diffusers_stable_diffusion_controlnet_pipeline") },
    openVinoInpaintingMask: { status: inpaintApi.status === "AVAILABLE" ? "SUPPORTED_API_MODEL_UNQUALIFIED" : "NOT_SUPPORTED", evidence: inpaintApi },
    openVinoGenAiStructuralControl: inventory.openVinoGenAiStructuralControl,
    historicalOpenVinoControlNetNotebook: { status: "DOCUMENTED_HISTORICAL_CUSTOM_PIPELINE_NOT_INSTALLED", source: "https://docs.openvino.ai/2023.3/notebooks/235-controlnet-stable-diffusion-with-output.html" },
  };
  const sourceReview = {
    modelId: "lllyasviel/control_v11p_sd15_openpose", exactRevision: null, license: null,
    provenanceStatus: "CONTROL_MODEL_PROVENANCE_BLOCKED",
    reason: "The configured local metadata proxy rejects outbound Hugging Face metadata requests; no executable source was downloaded or substituted.",
    baseModelCompatibility: "SD1.5_CLAIMED_BY_MODEL_ID_NOT_EXECUTION_QUALIFIED", networkCalls: 0,
  };
  const upgradePlan = {
    status: "CURRENT_RUNTIME_BLOCKED", currentVersions: inventory.runtimeVersions, targetVersions: null,
    reason: "No current, exact target Optimum/OpenVINO release exposing a supported ControlNet adapter was established from authoritative documentation. Upgrade analysis remains incomplete rather than guessing a target.",
    breakingChangeRisk: "UNKNOWN_REQUIRES_TARGET_SELECTION", rollbackStrategy: "Keep .venv-yimma-visual untouched; use a future disposable .venv-yimma-control-probe only after a target release is evidenced.",
    probeEnvironmentCreated: false,
  };
  const fixture = JSON.parse(fs.readFileSync(FIXTURES, "utf8")).fixtures[0];
  const executionPlan = {
    contractName: "StructuralControlExecutionPlan", schemaVersion: "1.0.0",
    adapterId: adapter.adapterId, controlMechanism: adapter.controlMechanism, backend: adapter.backend,
    genericFixtureId: fixture.id, selectedChannel: "ENTITY_REGION", channelMappings: CHANNEL_MAPPING,
    expectedPipelineClass: "optimum.intel.OVStableDiffusionInpaintPipeline", requiredInputs: ["prompt", "image", "mask_image"],
    promptOnlyFallbackUsed: false, modelSource: sourceReview,
    memoryRequirement: { safetyReserveBytes: 536870912, status: "PRESERVED_FUTURE_LOAD_COMPILE_PROBE_REQUIRED" },
    executionReadiness: "BLOCKED_BEFORE_MODEL_LOAD", identityConditioningEnabled: false,
    productionExecutionEnabled: false, scene3ExecutionEnabled: false, candidate5GenerationEnabled: false,
  };
  return { supportMatrix, sourceReview, upgradePlan, executionPlan };
}

function runQualification() {
  const run = runPythonJsonScript(PROBE, ["--output", INVENTORY], { pythonExecutable: resolveVisualRuntimePython() });
  if (!run.ok) throw new Error(`CONTROL_EXECUTION_INVENTORY_FAILED:${run.error}`);
  const evidence = buildEvidence(run.result);
  write(MATRIX, evidence.supportMatrix); write(SOURCE_REVIEW, evidence.sourceReview); write(UPGRADE_PLAN, evidence.upgradePlan); write(PLAN, evidence.executionPlan);
  return { status: "STRUCTURAL_CONTROL_EXECUTION_PATH_BLOCKED", inventory: run.result, ...evidence, blockers: ["OPENVINO_CONTROLNET_EXECUTION_NOT_SUPPORTED", "CONTROL_MODEL_PROVENANCE_BLOCKED", "NO_QUALIFIED_INPAINT_MODEL_PACKAGE"] };
}
if (require.main === module) { try { console.log(JSON.stringify(runQualification(), null, 2)); } catch (error) { console.error(error.stack || error.message); process.exit(1); } }
module.exports = { runQualification, buildEvidence, INVENTORY, MATRIX, SOURCE_REVIEW, UPGRADE_PLAN, PLAN };
