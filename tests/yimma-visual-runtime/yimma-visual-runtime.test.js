"use strict";

const assert = require("assert");
const fs = require("fs");
const path = require("path");
const { loadBrushHairSceneSpecification } = require("../../scripts/build-visual-synthesis-conditioning-artifacts");
const {
  createCompiler,
  createStableJson,
} = require("../../lib/visual-synthesis-conditioning");
const { compileEffectiveContacts } = require("../../lib/visual-synthesis-conditioning/effectiveContactCompiler");
const {
  CHANNEL_SUPPORT,
  PRE_DOWNLOAD_STATUSES,
  QUALIFICATION_STATUSES,
  OVERALL_RUNTIME_STATUSES,
  NOT_AVAILABLE,
  createLocalVisualModelAdapter,
  createTranslationPlan,
  createYimmaVisualRuntime,
  validateLockedExecutionState,
  compareVersionStrings,
  PYTORCH_WINDOWS_MIN_DRIVER,
  selectIntelBackend,
  buildSd15CandidateReview,
  scanRuntimeSafety,
  checkOpenVinoDiffusionPackage,
  createComponentDiagnosticResult,
  classifyCompileDiagnostic,
} = require("../../lib/yimma-visual-runtime");
const {
  buildCandidateManifest,
  buildQualificationArtifacts,
} = require("../../scripts/build-local-visual-runtime-artifacts");

const PROJECT_ROOT = path.resolve(__dirname, "../..");

function expectThrows(fn, expectedSubstring) {
  let thrown = null;
  try {
    fn();
  } catch (error) {
    thrown = error;
  }
  assert(thrown, `Expected error containing "${expectedSubstring}"`);
  assert(
    String(thrown.message || thrown).includes(expectedSubstring),
    `Expected error containing "${expectedSubstring}", received "${thrown && (thrown.message || thrown)}"`
  );
}

function createHardwareProfile(overrides = {}) {
  return {
    hardwareProfileId: "test_hardware_profile",
    manufacturer: "Test",
    model: "Machine",
    cpuModel: "Test CPU",
    cpuLogicalCores: 8,
    systemRamBytes: 16 * 1024 * 1024 * 1024,
    availableRamBytes: 8 * 1024 * 1024 * 1024,
    memoryLoadPercent: 50,
    osPlatform: "win32",
    osRelease: "10.0.0",
    gpu: {
      gpuName: "Integrated Test GPU",
      displayMemoryMb: "8192 MB",
      dedicatedMemoryMb: "128 MB",
      sharedMemoryMb: "8064 MB",
      driverModel: "WDDM 3.2",
    },
    disk: {
      rootPath: "C:\\",
      availableBytes: 250 * 1024 * 1024 * 1024,
      totalBytes: 512 * 1024 * 1024 * 1024,
    },
    python: {
      pythonVersion: "3.12",
      moduleAvailability: {
        torch: true,
        diffusers: true,
        openvino: false,
        onnxruntime: false,
      },
    },
    availableLocalRuntimesBackends: ["pytorch"],
    supportsCuda: false,
    supportsNvidia: false,
    adapterRamAuthority: "UNTRUSTED_FOR_INTEGRATED_GPU",
    ...overrides,
  };
}

function createPassAdapter() {
  return createLocalVisualModelAdapter({
    adapterId: "pass_adapter",
    adapterVersion: "1.0.0",
    runtimeBackend: "pytorch",
    modelFamily: "test_family",
    localModelIdentifier: "test_model",
    supportsLocalExecution: true,
    supportsOfflineExecution: true,
    precisionModes: ["fp16"],
    hardwareRequirements: {
      acceleratorType: "intel_compatible_or_cpu",
    },
    channelSupport: {
      IDENTITY: CHANNEL_SUPPORT.ADAPTED,
      ENTITY_REGION: CHANNEL_SUPPORT.ADAPTED,
      POSE: CHANNEL_SUPPORT.ADAPTED,
      RELATIONSHIP_GRAPH: CHANNEL_SUPPORT.ADAPTED,
      CONTACT_MAP: CHANNEL_SUPPORT.ADAPTED,
      DEPTH: CHANNEL_SUPPORT.ADAPTED,
      ATTENTION: CHANNEL_SUPPORT.ADAPTED,
      STYLE: CHANNEL_SUPPORT.DIRECT,
      CONTINUITY: CHANNEL_SUPPORT.ADAPTED,
      SENSORY: CHANNEL_SUPPORT.DIRECT,
      NEGATIVE_CONSTRAINTS: CHANNEL_SUPPORT.DIRECT,
      OUTPUT_REQUIREMENTS: CHANNEL_SUPPORT.DIRECT,
    },
    runCapabilityProbe(context) {
      return {
        backend: "pytorch",
        precision: "fp16",
        diskUsageBytes: 1024,
        modelDownloaded: true,
        diagnosticOutputProduced: true,
        load: {
          pass: true,
          reason: "LOADED",
          ramBeforeLoadBytes: context.hardwareProfile.availableRamBytes,
          ramAfterLoadBytes: context.hardwareProfile.availableRamBytes - 1024 * 1024 * 1024,
          loadDurationMs: 2500,
        },
        inference: {
          pass: true,
          reason: "INFERENCE_SUCCEEDED",
          resolution: { width: 512, height: 512 },
          durationMs: 5200,
          ramAfterInferenceBytes: context.hardwareProfile.availableRamBytes - 1200 * 1024 * 1024,
          peakObservedMemoryBytes: 2 * 1024 * 1024 * 1024,
        },
        identity: { pass: true, reason: "REFERENCE_CONDITIONING_SUPPORTED" },
        spatial: { pass: true, reason: "POSE_DEPTH_CONTROL_SUPPORTED" },
        contact: { pass: true, reason: "DETERMINISTIC_TRANSLATION_AVAILABLE" },
        blockers: [],
        recommendedUse: "first_local_executor_candidate",
      };
    },
    normalizeProbeResult(result) {
      return result;
    },
  });
}

function createRejectedAdapter() {
  return createLocalVisualModelAdapter({
    adapterId: "reject_adapter",
    adapterVersion: "1.0.0",
    runtimeBackend: "pytorch",
    modelFamily: "test_family",
    localModelIdentifier: "test_model",
    supportsLocalExecution: true,
    supportsOfflineExecution: true,
    precisionModes: ["fp16"],
    hardwareRequirements: {},
    channelSupport: {
      IDENTITY: CHANNEL_SUPPORT.UNSUPPORTED,
      ENTITY_REGION: CHANNEL_SUPPORT.UNSUPPORTED,
      POSE: CHANNEL_SUPPORT.UNSUPPORTED,
      RELATIONSHIP_GRAPH: CHANNEL_SUPPORT.UNSUPPORTED,
      CONTACT_MAP: CHANNEL_SUPPORT.UNSUPPORTED,
      DEPTH: CHANNEL_SUPPORT.UNSUPPORTED,
      ATTENTION: CHANNEL_SUPPORT.UNSUPPORTED,
      STYLE: CHANNEL_SUPPORT.DIRECT,
      CONTINUITY: CHANNEL_SUPPORT.UNSUPPORTED,
      SENSORY: CHANNEL_SUPPORT.DIRECT,
      NEGATIVE_CONSTRAINTS: CHANNEL_SUPPORT.DIRECT,
      OUTPUT_REQUIREMENTS: CHANNEL_SUPPORT.DIRECT,
    },
    runCapabilityProbe() {
      return {
        backend: "pytorch",
        precision: "fp16",
        diskUsageBytes: 0,
        modelDownloaded: false,
        diagnosticOutputProduced: false,
        load: {
          pass: false,
          reason: "OUT_OF_MEMORY",
          ramBeforeLoadBytes: 1024,
          ramAfterLoadBytes: NOT_AVAILABLE,
          loadDurationMs: NOT_AVAILABLE,
        },
        inference: {
          pass: false,
          reason: "NOT_RUN",
          resolution: null,
          durationMs: NOT_AVAILABLE,
          ramAfterInferenceBytes: NOT_AVAILABLE,
          peakObservedMemoryBytes: NOT_AVAILABLE,
        },
        identity: { pass: false, reason: "IDENTITY_PATH_UNAVAILABLE" },
        spatial: { pass: false, reason: "STRUCTURAL_CONTROL_UNAVAILABLE" },
        contact: { pass: false, reason: "CONTACT_TRANSLATION_UNAVAILABLE" },
        blockers: ["OUT_OF_MEMORY"],
        recommendedUse: "rejected",
      };
    },
    normalizeProbeResult(result) {
      return result;
    },
  });
}

function scanRuntimeSource() {
  const root = path.join(PROJECT_ROOT, "lib", "yimma-visual-runtime");
  const forbiddenTokens = [
    "brush_hair",
    "scene_03",
    "hairbrush",
    "put_on_shoes",
    "shoe_right",
  ];
  const offenders = [];

  for (const fileName of fs.readdirSync(root)) {
    const filePath = path.join(root, fileName);
    const source = fs.readFileSync(filePath, "utf8");
    for (const token of forbiddenTokens) {
      if (source.toLowerCase().includes(token.toLowerCase())) {
        offenders.push({ fileName, token });
      }
    }
  }

  assert.deepStrictEqual(offenders, [], `Forbidden tokens found in yimma-visual-runtime: ${JSON.stringify(offenders)}`);
}

function run() {
  const compiler = createCompiler();
  const conditioningPackage = compiler.compile(loadBrushHairSceneSpecification());
  const effectiveContacts = compileEffectiveContacts(conditioningPackage);

  assert.strictEqual(conditioningPackage.contactMap.contacts.length, 5);
  assert.strictEqual(effectiveContacts.originalContactCount, 5);
  assert.strictEqual(effectiveContacts.effectiveContactCount, 2);
  const holdContact = effectiveContacts.effectiveContacts.find((entry) => entry.relationshipType === "HOLDS");
  const surfaceContact = effectiveContacts.effectiveContacts.find((entry) => entry.relationshipType === "CONTACT");
  assert(holdContact);
  assert(surfaceContact);
  assert.strictEqual(holdContact.contributorCount, 3);
  assert.strictEqual(surfaceContact.contributorCount, 2);
  assert.strictEqual(surfaceContact.targetRegion, "top_of_hair");
  assert(surfaceContact.contributors.some((entry) => entry.targetRegion === "hair"));

  const reorderedEffectiveContacts = compileEffectiveContacts({
    ...conditioningPackage,
    contactMap: {
      ...conditioningPackage.contactMap,
      contacts: conditioningPackage.contactMap.contacts.slice().reverse(),
    },
  });
  const normalizeEffectiveContactsForComparison = (value) =>
    value.effectiveContacts.map(({ order, ...contact }) => contact);
  assert.strictEqual(
    createStableJson(normalizeEffectiveContactsForComparison(effectiveContacts)),
    createStableJson(normalizeEffectiveContactsForComparison(reorderedEffectiveContacts))
  );

  const runtime = createYimmaVisualRuntime();
  const passResult = runtime.qualifyAdapter(createPassAdapter(), conditioningPackage, {
    hardwareProfile: createHardwareProfile(),
    candidate: {
      candidateId: "pass_candidate",
      modelFamily: "test_family",
      modelVersion: "1.0",
      source: "test",
      license: { identifier: "test" },
      estimatedDownloadSizeBytes: 1024,
      runtimeBackend: "pytorch",
      requiredBackends: ["pytorch"],
      defaultPrecision: "fp16",
    },
  }).qualificationResult;
  assert.strictEqual(passResult.preDownloadStatus, PRE_DOWNLOAD_STATUSES.READY_FOR_DOWNLOAD);
  assert.strictEqual(passResult.qualificationStatus, QUALIFICATION_STATUSES.LOCAL_EXECUTOR_QUALIFIED);
  assert.strictEqual(passResult.fiveQualificationQuestions.MODEL_LOAD.pass, true);
  assert.strictEqual(passResult.fiveQualificationQuestions.LOCAL_DIAGNOSTIC_INFERENCE.pass, true);
  assert.strictEqual(passResult.productionExecutionEnabled, false);
  assert.strictEqual(passResult.scene3ExecutionEnabled, false);
  assert.strictEqual(passResult.candidate5GenerationEnabled, false);
  validateLockedExecutionState(passResult);

  const partialResult = runtime.qualifyAdapter(createPassAdapter(), conditioningPackage, {
    hardwareProfile: createHardwareProfile(),
    candidate: {
      candidateId: "partial_candidate",
      modelFamily: "test_family",
      modelVersion: "1.0",
      source: "test",
      license: { identifier: "test" },
      estimatedDownloadSizeBytes: 1024,
      runtimeBackend: "onnxruntime",
      requiredBackends: ["onnxruntime"],
      defaultPrecision: "fp16",
    },
  }).qualificationResult;
  assert.strictEqual(partialResult.preDownloadStatus, PRE_DOWNLOAD_STATUSES.REJECTED_PRE_DOWNLOAD);
  assert.strictEqual(partialResult.qualificationStatus, QUALIFICATION_STATUSES.LOCAL_EXECUTOR_REJECTED);
  assert(partialResult.blockers.includes("REQUIRED_CONTROL_RUNTIME_UNAVAILABLE"));

  const rejectedResult = runtime.qualifyAdapter(createRejectedAdapter(), conditioningPackage, {
    hardwareProfile: createHardwareProfile(),
    candidate: {
      candidateId: "reject_candidate",
      modelFamily: "test_family",
      modelVersion: "1.0",
      source: "test",
      license: { identifier: "test" },
      estimatedDownloadSizeBytes: 1024,
      runtimeBackend: "pytorch",
      requiredBackends: ["pytorch"],
      defaultPrecision: "fp16",
    },
  }).qualificationResult;
  assert.strictEqual(rejectedResult.qualificationStatus, QUALIFICATION_STATUSES.LOCAL_EXECUTOR_REJECTED);
  assert.strictEqual(rejectedResult.fiveQualificationQuestions.MODEL_LOAD.reason, "OUT_OF_MEMORY");
  assert.strictEqual(rejectedResult.resourceMeasurements.ramAfterLoadBytes, NOT_AVAILABLE);

  const summary = runtime.summarizeQualification([rejectedResult]);
  assert.strictEqual(summary.overallQualificationStatus, OVERALL_RUNTIME_STATUSES.NO_LOCAL_EXECUTOR_QUALIFIED);
  assert.strictEqual(summary.productionExecutionEnabled, false);

  const translationPlan = createTranslationPlan(conditioningPackage, effectiveContacts, createPassAdapter());
  assert.strictEqual(translationPlan.contactTranslator, "effective_contact_control_plan");
  assert(translationPlan.channelMapping.some((entry) => entry.channel === "CONTACT_MAP" && entry.support === CHANNEL_SUPPORT.ADAPTED));

  expectThrows(
    () => runtime.execute({ productionExecutionEnabled: false, scene3ExecutionEnabled: false, candidate5GenerationEnabled: false }),
    "LOCAL_VISUAL_RUNTIME_EXECUTION_LOCKED"
  );

  const candidateManifest = buildCandidateManifest();
  assert.strictEqual(candidateManifest.candidates.length, 4);
  assert(candidateManifest.candidates.every((candidate) => candidate.license.identifier));

  assert.strictEqual(compareVersionStrings("32.0.101.8801", PYTORCH_WINDOWS_MIN_DRIVER), 0);
  assert(compareVersionStrings("32.0.101.8626", PYTORCH_WINDOWS_MIN_DRIVER) < 0);

  const backendSelection = selectIntelBackend({
    gpuDriverVersion: "32.0.101.8626",
  });
  assert.strictEqual(backendSelection.selectedBackend, "openvino_gpu");
  const pytorchEntry = backendSelection.evaluatedBackends.find((entry) => entry.backendId === "pytorch_xpu");
  assert.strictEqual(pytorchEntry.reason, "INTEL_DRIVER_BELOW_PYTORCH_WINDOWS_MINIMUM");

  const sd15Review = buildSd15CandidateReview();
  assert.strictEqual(sd15Review.candidateId, "sd15_control_path_v1");
  assert.strictEqual(sd15Review.license.identifier, "creativeml-openrail-m");
  assert.strictEqual(sd15Review.conditioningChannelSupport.CONTACT_MAP, CHANNEL_SUPPORT.ADAPTED);

  const artifactBuild = buildQualificationArtifacts();
  assert.strictEqual(artifactBuild.summary.overall.overallQualificationStatus, OVERALL_RUNTIME_STATUSES.NO_LOCAL_EXECUTOR_QUALIFIED);
  assert.strictEqual(artifactBuild.summary.productionExecutionEnabled, false);
  assert.strictEqual(artifactBuild.summary.candidate5GenerationEnabled, false);
  assert.strictEqual(artifactBuild.summary.paidProviderCalls, 0);
  assert.strictEqual(artifactBuild.summary.cloudInferenceCalls, 0);
  assert.strictEqual(artifactBuild.summary.productionImageGenerations, 0);
  assert.strictEqual(artifactBuild.summary.diagnosticLocalGenerations, 0);
  assert.strictEqual(artifactBuild.summary.modelDownloads, 0);
  assert(fs.existsSync(path.join(PROJECT_ROOT, "data", "local-visual-runtime", "hardware_capability_report_v1.json")));
  assert(fs.existsSync(path.join(PROJECT_ROOT, "data", "local-visual-runtime", "qualification_summary_v1.json")));
  assert(fs.existsSync(path.join(PROJECT_ROOT, "data", "visual-synthesis-conditioning", "brush_hair", "scene_03", "effective_contact_map_v1.json")));

  scanRuntimeSource();
  const safetyScan = scanRuntimeSafety();
  assert.strictEqual(safetyScan.pass, true, JSON.stringify(safetyScan.findings));

  const integrityRoot = fs.mkdtempSync(path.join(PROJECT_ROOT, ".tmp", "openvino-package-"));
  const contract = {
    loaderFamily: "test_loader",
    loaderVersion: "1.0",
    pipelineClass: "TestPipeline",
    fileRequirements: [
      { id: "root", component: "root", path: "model_index.json", requirement: "REQUIRED" },
      { id: "unet_config", component: "unet", path: "unet/config.json", requirement: "REQUIRED" },
      { id: "unet_xml", component: "unet", path: "unet/openvino_model.xml", requirement: "REQUIRED" },
      { id: "unet_bin", component: "unet", path: "unet/openvino_model.bin", requirement: "REQUIRED" },
      { id: "vae_config", component: "vae_decoder", path: "vae_decoder/config.json", requirement: "REQUIRED" },
      { id: "vae_xml", component: "vae_decoder", path: "vae_decoder/openvino_model.xml", requirement: "REQUIRED" },
      { id: "vae_bin", component: "vae_decoder", path: "vae_decoder/openvino_model.bin", requirement: "REQUIRED" },
      { id: "text_config", component: "text_encoder", path: "text_encoder/config.json", requirement: "REQUIRED" },
      { id: "text_xml", component: "text_encoder", path: "text_encoder/openvino_model.xml", requirement: "REQUIRED" },
      { id: "text_bin", component: "text_encoder", path: "text_encoder/openvino_model.bin", requirement: "REQUIRED" },
      { id: "scheduler", component: "scheduler", path: "scheduler/scheduler_config.json", requirement: "REQUIRED" },
      { id: "optional_safety", component: "safety_checker", path: "safety_checker/config.json", requirement: "OPTIONAL" },
    ],
  };
  const missingConfig = checkOpenVinoDiffusionPackage(integrityRoot, contract);
  assert.strictEqual(missingConfig.status, "FAIL");
  assert(missingConfig.missingFiles.includes("unet/config.json"));
  for (const relativePath of contract.fileRequirements.filter((entry) => entry.requirement === "REQUIRED").map((entry) => entry.path)) {
    const targetPath = path.join(integrityRoot, relativePath);
    fs.mkdirSync(path.dirname(targetPath), { recursive: true });
    fs.writeFileSync(targetPath, "fixture", "utf8");
  }
  const passingPackage = checkOpenVinoDiffusionPackage(integrityRoot, contract);
  assert.strictEqual(passingPackage.status, "PASS");
  assert.strictEqual(passingPackage.loadEligible, true);
  for (const missingPath of [
    "unet/openvino_model.xml",
    "unet/openvino_model.bin",
    "vae_decoder/openvino_model.xml",
    "text_encoder/openvino_model.bin",
    "scheduler/scheduler_config.json",
  ]) {
    fs.rmSync(path.join(integrityRoot, missingPath));
    const failedCheck = checkOpenVinoDiffusionPackage(integrityRoot, contract);
    assert.strictEqual(failedCheck.status, "FAIL");
    assert(failedCheck.missingFiles.includes(missingPath));
    fs.mkdirSync(path.dirname(path.join(integrityRoot, missingPath)), { recursive: true });
    fs.writeFileSync(path.join(integrityRoot, missingPath), "fixture", "utf8");
  }
  fs.rmSync(path.join(integrityRoot, "model_index.json"));
  assert.strictEqual(checkOpenVinoDiffusionPackage(integrityRoot, contract).loadEligible, false);
  fs.rmSync(integrityRoot, { recursive: true, force: true });

  const componentResult = createComponentDiagnosticResult("unet", "revision", "GPU");
  assert.strictEqual(componentResult.compileResult, "NOT_RUN");
  const successfulComponentSummary = classifyCompileDiagnostic([
    { componentId: "text_encoder", compileResult: "PASS", lastCheckpoint: "COMPILE_COMPLETED" },
  ]);
  assert.strictEqual(successfulComponentSummary.rootCauseClassification, "NOT_APPLICABLE");
  const terminatedComponentSummary = classifyCompileDiagnostic([
    { componentId: "unet", compileResult: "UNKNOWN", lastCheckpoint: "COMPILE_STARTED" },
  ]);
  assert.strictEqual(terminatedComponentSummary.rootCauseClassification, "UNET_GPU_COMPILE_FAILURE");
  assert.strictEqual(terminatedComponentSummary.rootCauseConfidence, "STRONG_EVIDENCE");
  const readFailureSummary = classifyCompileDiagnostic([
    { componentId: "vae_decoder", compileResult: "UNKNOWN", lastCheckpoint: "OV_MODEL_READ_STARTED" },
  ]);
  assert.strictEqual(readFailureSummary.rootCauseConfidence, "UNRESOLVED");

  console.log("Yimma Visual Runtime tests PASS");
}

if (require.main === module) {
  try {
    run();
  } catch (error) {
    console.error("Yimma Visual Runtime tests FAIL");
    console.error(error instanceof Error ? error.stack || error.message : error);
    process.exit(1);
  }
}

module.exports = {
  run,
};
