"use strict";

const fs = require("fs");
const path = require("path");
const { loadBrushHairSceneSpecification } = require("./build-visual-synthesis-conditioning-artifacts");
const { createCompiler } = require("../lib/visual-synthesis-conditioning");
const { compileEffectiveContacts } = require("../lib/visual-synthesis-conditioning/effectiveContactCompiler");
const {
  createLocalVisualModelAdapter,
  createYimmaVisualRuntime,
  collectHardwareProfile,
  CHANNEL_SUPPORT,
} = require("../lib/yimma-visual-runtime");

const PROJECT_ROOT = path.resolve(__dirname, "..");
const DATA_ROOT = path.join(PROJECT_ROOT, "data", "local-visual-runtime");
const CANDIDATES_PATH = path.join(DATA_ROOT, "local_visual_model_candidates_v1.json");
const HARDWARE_REPORT_PATH = path.join(DATA_ROOT, "hardware_capability_report_v1.json");
const SUMMARY_PATH = path.join(DATA_ROOT, "qualification_summary_v1.json");
const EFFECTIVE_CONTACT_PATH = path.join(
  PROJECT_ROOT,
  "data",
  "visual-synthesis-conditioning",
  "brush_hair",
  "scene_03",
  "effective_contact_map_v1.json"
);

function ensureDirectory(dirPath) {
  fs.mkdirSync(dirPath, { recursive: true });
}

function writeJson(filePath, value) {
  ensureDirectory(path.dirname(filePath));
  fs.writeFileSync(filePath, `${JSON.stringify(value, null, 2)}\n`, "utf8");
}

function buildCandidateManifest() {
  return {
    contractName: "LocalVisualModelCandidateManifest",
    schemaVersion: "1.0.0",
    candidates: [
      {
        candidateId: "sd15_control_path_v1",
        modelFamily: "stable_diffusion_1_x",
        modelVersion: "1.5-class",
        source: "REQUIRES_REVIEW",
        license: {
          identifier: "REQUIRES_REVIEW",
          commercialUse: "REQUIRES_REVIEW",
          redistribution: "REQUIRES_REVIEW",
        },
        estimatedDownloadSizeBytes: "NOT_AVAILABLE",
        estimatedDiskRequirementBytes: "NOT_AVAILABLE",
        runtimeBackend: "diffusers_pytorch",
        requiredBackends: ["pytorch"],
        defaultPrecision: "fp16",
        precisionModes: ["fp16", "fp32"],
        hardwareRequirements: {
          acceleratorType: "intel_compatible_or_cpu",
          supportsSharedMemoryArchitecture: true,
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
      },
      {
        candidateId: "sd2_control_path_v1",
        modelFamily: "stable_diffusion_2_x",
        modelVersion: "2.x-class",
        source: "REQUIRES_REVIEW",
        license: {
          identifier: "REQUIRES_REVIEW",
          commercialUse: "REQUIRES_REVIEW",
          redistribution: "REQUIRES_REVIEW",
        },
        estimatedDownloadSizeBytes: "NOT_AVAILABLE",
        estimatedDiskRequirementBytes: "NOT_AVAILABLE",
        runtimeBackend: "diffusers_pytorch",
        requiredBackends: ["pytorch"],
        defaultPrecision: "fp16",
        precisionModes: ["fp16", "fp32"],
        hardwareRequirements: {
          acceleratorType: "intel_compatible_or_cpu",
          supportsSharedMemoryArchitecture: true,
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
      },
      {
        candidateId: "sdxl_fast_path_v1",
        modelFamily: "sdxl_class",
        modelVersion: "sdxl-fast-class",
        source: "REQUIRES_REVIEW",
        license: {
          identifier: "REQUIRES_REVIEW",
          commercialUse: "REQUIRES_REVIEW",
          redistribution: "REQUIRES_REVIEW",
        },
        estimatedDownloadSizeBytes: "NOT_AVAILABLE",
        estimatedDiskRequirementBytes: "NOT_AVAILABLE",
        runtimeBackend: "diffusers_pytorch",
        requiredBackends: ["pytorch"],
        defaultPrecision: "fp16",
        precisionModes: ["fp16", "fp32"],
        hardwareRequirements: {
          acceleratorType: "intel_compatible_or_cpu",
          supportsSharedMemoryArchitecture: true,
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
      },
      {
        candidateId: "sd3_medium_path_v1",
        modelFamily: "stable_diffusion_3_medium_class",
        modelVersion: "3.x-medium-class",
        source: "REQUIRES_REVIEW",
        license: {
          identifier: "REQUIRES_REVIEW",
          commercialUse: "REQUIRES_REVIEW",
          redistribution: "REQUIRES_REVIEW",
        },
        estimatedDownloadSizeBytes: "NOT_AVAILABLE",
        estimatedDiskRequirementBytes: "NOT_AVAILABLE",
        runtimeBackend: "diffusers_pytorch",
        requiredBackends: ["pytorch"],
        defaultPrecision: "fp16",
        precisionModes: ["fp16", "fp32"],
        hardwareRequirements: {
          acceleratorType: "intel_compatible_or_cpu",
          supportsSharedMemoryArchitecture: true,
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
      },
    ],
  };
}

function createAdapterFromCandidate(candidate) {
  return createLocalVisualModelAdapter({
    adapterId: `${candidate.candidateId}_adapter`,
    adapterVersion: "1.0.0",
    runtimeBackend: candidate.runtimeBackend,
    modelFamily: candidate.modelFamily,
    localModelIdentifier: candidate.candidateId,
    supportsLocalExecution: true,
    supportsOfflineExecution: true,
    precisionModes: candidate.precisionModes,
    hardwareRequirements: candidate.hardwareRequirements,
    channelSupport: candidate.channelSupport,
    runCapabilityProbe(context) {
      return {
        backend: candidate.runtimeBackend,
        precision: candidate.defaultPrecision,
        diskUsageBytes: 0,
        modelDownloaded: false,
        diagnosticOutputProduced: false,
        load: {
          pass: false,
          reason: context.preDownload.blockers[0] || "REJECTED_PRE_DOWNLOAD",
          ramBeforeLoadBytes: context.hardwareProfile.availableRamBytes,
          ramAfterLoadBytes: "NOT_AVAILABLE",
          loadDurationMs: "NOT_AVAILABLE",
        },
        inference: {
          pass: false,
          reason: context.preDownload.blockers[0] || "REJECTED_PRE_DOWNLOAD",
          resolution: null,
          durationMs: "NOT_AVAILABLE",
          ramAfterInferenceBytes: "NOT_AVAILABLE",
          peakObservedMemoryBytes: "NOT_AVAILABLE",
        },
        identity: {
          pass: false,
          reason: context.preDownload.blockers[0] || "REJECTED_PRE_DOWNLOAD",
        },
        spatial: {
          pass: false,
          reason: context.preDownload.blockers[0] || "REJECTED_PRE_DOWNLOAD",
        },
        contact: {
          pass: false,
          reason: context.preDownload.blockers[0] || "REJECTED_PRE_DOWNLOAD",
        },
        blockers: [...context.preDownload.blockers],
        recommendedUse: "blocked_until_runtime_backend_installed",
      };
    },
    normalizeProbeResult(result) {
      return result;
    },
  });
}

function buildQualificationArtifacts() {
  const compiler = createCompiler();
  const conditioningPackage = compiler.compile(loadBrushHairSceneSpecification());
  const effectiveContactMap = compileEffectiveContacts(conditioningPackage);
  writeJson(EFFECTIVE_CONTACT_PATH, {
    contractName: "EffectiveContactMap",
    schemaVersion: "1.0.0",
    sceneId: conditioningPackage.sceneId,
    lessonId: conditioningPackage.lessonId,
    ...effectiveContactMap,
  });

  const candidateManifest = buildCandidateManifest();
  writeJson(CANDIDATES_PATH, candidateManifest);

  const hardwareProfile = collectHardwareProfile();
  writeJson(HARDWARE_REPORT_PATH, hardwareProfile);

  const runtime = createYimmaVisualRuntime();
  const qualificationResults = candidateManifest.candidates.map((candidate) => {
    const adapter = createAdapterFromCandidate(candidate);
    const { qualificationResult } = runtime.qualifyAdapter(adapter, conditioningPackage, {
      hardwareProfile,
      candidate,
    });

    const candidateRoot = path.join(DATA_ROOT, "probes", candidate.candidateId);
    writeJson(path.join(candidateRoot, "capability_report.json"), qualificationResult);
    writeJson(path.join(candidateRoot, "resource_report.json"), qualificationResult.resourceMeasurements);
    writeJson(path.join(candidateRoot, "channel_mapping.json"), qualificationResult.conditioningChannelSupport);
    writeJson(path.join(candidateRoot, "translation_plan.json"), qualificationResult.translationPlan);
    writeJson(path.join(candidateRoot, "diagnostic_execution.json"), qualificationResult.diagnostics);

    return qualificationResult;
  });

  const summary = {
    contractName: "LocalExecutorQualificationSummary",
    schemaVersion: "1.0.0",
    hardwareProfileId: hardwareProfile.hardwareProfileId,
    overall: runtime.summarizeQualification(qualificationResults),
    candidates: qualificationResults,
    productionExecutionEnabled: false,
    scene3ExecutionEnabled: false,
    candidate5GenerationEnabled: false,
    networkActivityForModelDownloads: 0,
    paidProviderCalls: 0,
    cloudInferenceCalls: 0,
    productionImageGenerations: 0,
    diagnosticLocalGenerations: qualificationResults.reduce(
      (sum, entry) => sum + entry.diagnosticLocalGenerations,
      0
    ),
    modelDownloads: qualificationResults.reduce((sum, entry) => sum + entry.modelDownloads, 0),
  };
  writeJson(SUMMARY_PATH, summary);

  return {
    conditioningPackage,
    effectiveContactMap,
    hardwareProfile,
    candidateManifest,
    qualificationResults,
    summary,
  };
}

if (require.main === module) {
  const result = buildQualificationArtifacts();
  console.log(
    JSON.stringify(
      {
        overallQualificationStatus: result.summary.overall.overallQualificationStatus,
        candidateCount: result.qualificationResults.length,
        hardwareProfilePath: path.relative(PROJECT_ROOT, HARDWARE_REPORT_PATH),
      },
      null,
      2
    )
  );
}

module.exports = {
  DATA_ROOT,
  CANDIDATES_PATH,
  HARDWARE_REPORT_PATH,
  SUMMARY_PATH,
  EFFECTIVE_CONTACT_PATH,
  buildCandidateManifest,
  createAdapterFromCandidate,
  buildQualificationArtifacts,
};
