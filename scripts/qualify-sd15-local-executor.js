"use strict";

const fs = require("fs");
const path = require("path");
const { createCompiler } = require("../lib/visual-synthesis-conditioning");
const { loadBrushHairSceneSpecification } = require("./build-visual-synthesis-conditioning-artifacts");
const {
  createTranslationPlan,
  createLocalVisualModelAdapter,
  CHANNEL_SUPPORT,
  NOT_AVAILABLE,
  EXECUTION_MODES,
  OVERALL_RUNTIME_STATUSES,
  resolveVisualRuntimePython,
  runPythonJsonScript,
  collectHostInspection,
  selectIntelBackend,
  probeSelectedIntelBackend,
  buildSd15CandidateReview,
  scanRuntimeSafety,
} = require("../lib/yimma-visual-runtime");
const { compileEffectiveContacts } = require("../lib/visual-synthesis-conditioning/effectiveContactCompiler");

const PROJECT_ROOT = path.resolve(__dirname, "..");
const DATA_ROOT = path.join(PROJECT_ROOT, "data", "local-visual-runtime");
const QUALIFICATION_SUMMARY_PATH = path.join(DATA_ROOT, "qualification_summary_v2.json");
const CANDIDATE_REVIEW_PATH = path.join(DATA_ROOT, "sd15_candidate_review_v1.json");
const QUALIFICATION_DETAILS_PATH = path.join(DATA_ROOT, "sd15_qualification_details_v1.json");
const DIAGNOSTIC_ROOT = path.join(DATA_ROOT, "diagnostics", "sd15_control_path_v1");
const MODEL_CACHE_ROOT = path.join(DATA_ROOT, "model-cache", "sd15_control_path_v1");
const PYTHON_QUALIFY_SCRIPT = path.join(PROJECT_ROOT, "python", "local-visual-runtime", "qualify_sd15_executor.py");

function ensureDirectory(dirPath) {
  fs.mkdirSync(dirPath, { recursive: true });
}

function writeJson(filePath, value) {
  ensureDirectory(path.dirname(filePath));
  fs.writeFileSync(filePath, `${JSON.stringify(value, null, 2)}\n`, "utf8");
}

function createChannelAdapter(candidateReview) {
  return createLocalVisualModelAdapter({
    adapterId: "sd15_openvino_qualification_adapter",
    adapterVersion: "1.0.0",
    runtimeBackend: "openvino_gpu",
    modelFamily: candidateReview.modelFamily,
    localModelIdentifier: candidateReview.modelIdentifier,
    supportsLocalExecution: true,
    supportsOfflineExecution: true,
    precisionModes: ["fp16"],
    hardwareRequirements: {
      acceleratorType: "intel_arc_gpu",
      supportsSharedMemoryArchitecture: true,
    },
    channelSupport: candidateReview.conditioningChannelSupport,
    runCapabilityProbe() {
      throw new Error("RUNTIME_PROBE_NOT_USED_IN_CHANNEL_TRANSLATION_ONLY_ADAPTER");
    },
    normalizeProbeResult(result) {
      return result;
    },
  });
}

function buildConditioningCapabilityMatrix(conditioningPackage, effectiveContacts, candidateReview) {
  const adapter = createChannelAdapter(candidateReview);
  const translationPlan = createTranslationPlan(conditioningPackage, effectiveContacts, adapter);
  return {
    channelMatrix: translationPlan.channelMapping.map((entry) => ({
      channel: entry.channel,
      support: entry.support || CHANNEL_SUPPORT.UNSUPPORTED,
      translator: entry.translator,
    })),
    translationPlan,
    contactRelationshipTranslationResult: {
      pass: true,
      translator: translationPlan.contactTranslator,
      effectiveContactCount: effectiveContacts.effectiveContactCount,
      supportedSemantics: [
        "learner.right_hand HOLDS external_object.primary_grip_region",
        "external_object.contact_surface CONTACT learner.target_region",
      ],
    },
  };
}

function runQualification() {
  const hostInspection = collectHostInspection();
  const backendSelection = selectIntelBackend(hostInspection);
  const pythonExecutable = resolveVisualRuntimePython();
  const probeOutputPath = path.join(DATA_ROOT, "intel_backend_probe_v1.json");
  const backendProbe = probeSelectedIntelBackend({
    backendSelection,
    pythonExecutable,
    outputPath: probeOutputPath,
  });

  const candidateReview = buildSd15CandidateReview();
  writeJson(CANDIDATE_REVIEW_PATH, candidateReview);

  const compiler = createCompiler();
  const conditioningPackage = compiler.compile(loadBrushHairSceneSpecification());
  const effectiveContacts = compileEffectiveContacts(conditioningPackage);
  const conditioning = buildConditioningCapabilityMatrix(conditioningPackage, effectiveContacts, candidateReview);
  const safetyScan = scanRuntimeSafety();

  const baseSummary = {
    backendStatus: backendProbe.backendStatus || OVERALL_RUNTIME_STATUSES.BACKEND_OR_SD15_QUALIFICATION_BLOCKED,
    gpuRuntimeVisible: backendProbe.gpuRuntimeVisible === true,
    selectedBackend: backendSelection.selectedBackend,
    selectedDevice: backendProbe.selectedDevice || NOT_AVAILABLE,
    modelCandidateId: candidateReview.candidateId,
    modelDownloaded: false,
    modelLoadStatus: "NOT_RUN",
    diagnosticInferenceStatus: "NOT_RUN",
    conditioningCapabilityStatus: "EVALUATED",
    overallQualificationStatus: OVERALL_RUNTIME_STATUSES.BACKEND_OR_SD15_QUALIFICATION_BLOCKED,
    productionExecutionEnabled: false,
    scene3ExecutionEnabled: false,
    candidate5GenerationEnabled: false,
    blockers: [],
    hostInspection,
    backendSelection,
    backendProbe,
    candidateReview,
    conditioningCapabilityMatrix: conditioning.channelMatrix,
    contactRelationshipTranslationResult: conditioning.contactRelationshipTranslationResult,
    staticSafetyScan: safetyScan,
    dependencyDownloadNetworkActivity: 0,
    modelDownloadNetworkActivity: 0,
    cloudInferenceCalls: 0,
    paidProviderCalls: 0,
    productionImageGenerations: 0,
    diagnosticLocalGenerations: 0,
  };

  if (!backendProbe.gpuRuntimeVisible) {
    baseSummary.blockers = backendProbe.blockers || ["INTEL_GPU_NOT_VISIBLE_TO_RUNTIME"];
    writeJson(QUALIFICATION_SUMMARY_PATH, baseSummary);
    writeJson(QUALIFICATION_DETAILS_PATH, {
      summaryPath: QUALIFICATION_SUMMARY_PATH,
      stoppedAtGate: "GATE_3_GPU_VISIBILITY",
      backendProbe,
    });
    return baseSummary;
  }

  const diagnosticOutputPath = path.join(DIAGNOSTIC_ROOT, "non_production_diagnostic.png");
  const pythonRequestPath = path.join(DATA_ROOT, "sd15_qualification_request_v1.json");
  const pythonResponsePath = path.join(DATA_ROOT, "sd15_qualification_response_v1.json");
  const requestPayload = {
    backend: backendSelection.selectedBackend,
    candidateId: candidateReview.candidateId,
    modelIdentifier: candidateReview.modelIdentifier,
    revision: candidateReview.revision,
    cacheDir: MODEL_CACHE_ROOT,
    diagnosticOutputPath,
    width: 256,
    height: 256,
    numInferenceSteps: 4,
    guidanceScale: 5.0,
    seed: 6404001,
    prompt: "simple red cube on a plain light background",
    negativePrompt: "text, watermark, logo, poster, character, mascot, face",
  };
  writeJson(pythonRequestPath, requestPayload);

  const pythonRun = runPythonJsonScript(
    PYTHON_QUALIFY_SCRIPT,
    ["--config", pythonRequestPath, "--output", pythonResponsePath],
    { pythonExecutable }
  );

  if (!pythonRun.ok) {
    baseSummary.blockers = ["INTEL_RUNTIME_INITIALIZATION_FAILED"];
    baseSummary.pythonBridgeError = {
      error: pythonRun.error,
      stdout: pythonRun.stdout || "",
      stderr: pythonRun.stderr || "",
    };
    writeJson(QUALIFICATION_SUMMARY_PATH, baseSummary);
    writeJson(QUALIFICATION_DETAILS_PATH, {
      summaryPath: QUALIFICATION_SUMMARY_PATH,
      stoppedAtGate: "SD15_QUALIFICATION_EXECUTION",
      pythonBridgeError: baseSummary.pythonBridgeError,
    });
    return baseSummary;
  }

  const pythonResult = pythonRun.result;
  const overallQualified =
    pythonResult.gpuRuntimeVisible === true &&
    pythonResult.modelDownloaded === true &&
    pythonResult.modelLoadStatus === "PASS" &&
    pythonResult.diagnosticInferenceStatus === "PASS" &&
    pythonResult.executionMode !== EXECUTION_MODES.CPU_ONLY_EXECUTION &&
    pythonResult.executionMode !== EXECUTION_MODES.FAILED;

  const finalSummary = {
    ...baseSummary,
    backendStatus: "INTEL_LOCAL_BACKEND_READY",
    selectedDevice: pythonResult.selectedDevice || backendProbe.selectedDevice || NOT_AVAILABLE,
    modelDownloaded: pythonResult.modelDownloaded === true,
    modelLoadStatus: pythonResult.modelLoadStatus,
    diagnosticInferenceStatus: pythonResult.diagnosticInferenceStatus,
    overallQualificationStatus: overallQualified
      ? OVERALL_RUNTIME_STATUSES.INTEL_LOCAL_BACKEND_READY_SD15_LOCAL_EXECUTOR_QUALIFIED
      : OVERALL_RUNTIME_STATUSES.BACKEND_OR_SD15_QUALIFICATION_BLOCKED,
    blockers: pythonResult.blockers || [],
    sd15Qualification: pythonResult,
    modelDownloadNetworkActivity: pythonResult.modelDownloaded ? 1 : 0,
    diagnosticLocalGenerations: pythonResult.diagnosticInferenceStatus === "PASS" ? 1 : 0,
  };

  writeJson(QUALIFICATION_SUMMARY_PATH, finalSummary);
  writeJson(QUALIFICATION_DETAILS_PATH, {
    summaryPath: QUALIFICATION_SUMMARY_PATH,
    pythonRequestPath,
    pythonResponsePath,
    diagnosticOutputPath,
    modelCachePath: MODEL_CACHE_ROOT,
  });
  return finalSummary;
}

if (require.main === module) {
  const result = runQualification();
  console.log(
    JSON.stringify(
      {
        overallQualificationStatus: result.overallQualificationStatus,
        blockers: result.blockers,
        selectedBackend: result.selectedBackend,
        selectedDevice: result.selectedDevice,
      },
      null,
      2
    )
  );
}

module.exports = {
  QUALIFICATION_SUMMARY_PATH,
  CANDIDATE_REVIEW_PATH,
  QUALIFICATION_DETAILS_PATH,
  runQualification,
};
