"use strict";

const { validateConditioningPackage } = require("../visual-synthesis-conditioning");
const { compileEffectiveContacts } = require("../visual-synthesis-conditioning/effectiveContactCompiler");
const {
  CHANNEL_SUPPORT,
  PRE_DOWNLOAD_STATUSES,
  QUALIFICATION_STATUSES,
  OVERALL_RUNTIME_STATUSES,
  FIVE_QUESTIONS,
  NOT_AVAILABLE,
} = require("./localExecutorCapability");
const { createTranslationPlan } = require("./conditioningTranslation");
const { createResourceSnapshot } = require("./runtimeResourceMonitor");
const { validateLockedExecutionState } = require("./runtimeResultValidation");
const { validateLocalVisualModelAdapter } = require("./localVisualModelAdapter");

function assertPlainObject(value, label) {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    throw new Error(`${label}_MUST_BE_OBJECT`);
  }
}

function createChannelMatrix(adapter, conditioningPackage) {
  return conditioningPackage.capabilityManifest.requiredChannels.map((channel) => ({
    channel,
    support: adapter.channelSupport[channel] || CHANNEL_SUPPORT.UNSUPPORTED,
  }));
}

function evaluatePreDownload(candidate, hardwareProfile) {
  const blockers = [];
  const availableBackends = new Set(hardwareProfile.availableLocalRuntimesBackends || []);

  if ((candidate.requiredBackends || []).length === 0) {
    blockers.push("BACKEND_REQUIREMENTS_UNDECLARED");
  } else if (!(candidate.requiredBackends || []).some((backend) => availableBackends.has(backend))) {
    blockers.push("REQUIRED_CONTROL_RUNTIME_UNAVAILABLE");
  }

  const diskAvailable = hardwareProfile.disk?.availableBytes;
  if (
    typeof diskAvailable === "number" &&
    typeof candidate.estimatedDownloadSizeBytes === "number" &&
    diskAvailable < candidate.estimatedDownloadSizeBytes
  ) {
    blockers.push("MODEL_TOO_LARGE_FOR_AVAILABLE_DISK");
  }

  return {
    status: blockers.length === 0 ? PRE_DOWNLOAD_STATUSES.READY_FOR_DOWNLOAD : PRE_DOWNLOAD_STATUSES.REJECTED_PRE_DOWNLOAD,
    blockers: blockers.sort(),
  };
}

function normalizeQuestion(pass, reason, details = {}) {
  return {
    pass,
    reason,
    ...details,
  };
}

function createQualificationResult({ candidate, adapter, conditioningPackage, hardwareProfile, effectiveContacts }) {
  const preDownload = evaluatePreDownload(candidate, hardwareProfile);
  const translationPlan = createTranslationPlan(conditioningPackage, effectiveContacts, adapter);
  const channelMatrix = createChannelMatrix(adapter, conditioningPackage);
  const resourceSnapshot = createResourceSnapshot();

  const probeContext = {
    candidate,
    adapter,
    conditioningPackage,
    hardwareProfile,
    effectiveContacts,
    translationPlan,
    preDownload,
    resourceSnapshot,
  };

  let probeResult;
  if (preDownload.status === PRE_DOWNLOAD_STATUSES.REJECTED_PRE_DOWNLOAD) {
    probeResult = {
      modelDownloaded: false,
      diagnosticOutputProduced: false,
      backend: candidate.runtimeBackend,
      precision: candidate.defaultPrecision || NOT_AVAILABLE,
      load: normalizeQuestion(false, preDownload.blockers[0] || "REJECTED_PRE_DOWNLOAD", {
        ramBeforeLoadBytes: hardwareProfile.availableRamBytes,
        ramAfterLoadBytes: NOT_AVAILABLE,
        loadDurationMs: NOT_AVAILABLE,
      }),
      inference: normalizeQuestion(false, preDownload.blockers[0] || "REJECTED_PRE_DOWNLOAD", {
        resolution: null,
        durationMs: NOT_AVAILABLE,
      }),
      identity: normalizeQuestion(false, preDownload.blockers[0] || "REJECTED_PRE_DOWNLOAD"),
      spatial: normalizeQuestion(false, preDownload.blockers[0] || "REJECTED_PRE_DOWNLOAD"),
      contact: normalizeQuestion(false, preDownload.blockers[0] || "REJECTED_PRE_DOWNLOAD"),
      blockers: [...preDownload.blockers],
    };
  } else {
    probeResult = adapter.normalizeProbeResult(adapter.runCapabilityProbe(probeContext));
  }

  const qualificationStatus =
    probeResult.load.pass &&
    probeResult.inference.pass &&
    probeResult.identity.pass &&
    probeResult.spatial.pass &&
    probeResult.contact.pass
      ? QUALIFICATION_STATUSES.LOCAL_EXECUTOR_QUALIFIED
      : probeResult.load.pass || probeResult.inference.pass || probeResult.identity.pass || probeResult.spatial.pass || probeResult.contact.pass
        ? QUALIFICATION_STATUSES.LOCAL_EXECUTOR_PARTIALLY_QUALIFIED
        : QUALIFICATION_STATUSES.LOCAL_EXECUTOR_REJECTED;

  const result = {
    candidateId: candidate.candidateId,
    modelFamily: candidate.modelFamily,
    modelVersion: candidate.modelVersion,
    source: candidate.source,
    license: candidate.license,
    downloadSizeBytes: candidate.estimatedDownloadSizeBytes ?? NOT_AVAILABLE,
    diskUsageBytes: probeResult.diskUsageBytes ?? 0,
    runtimeBackend: probeResult.backend || candidate.runtimeBackend,
    precision: probeResult.precision || candidate.defaultPrecision || NOT_AVAILABLE,
    preDownloadStatus: preDownload.status,
    preDownloadBlockers: [...preDownload.blockers],
    modelDownloaded: probeResult.modelDownloaded === true,
    fiveQualificationQuestions: {
      [FIVE_QUESTIONS.MODEL_LOAD]: probeResult.load,
      [FIVE_QUESTIONS.LOCAL_DIAGNOSTIC_INFERENCE]: probeResult.inference,
      [FIVE_QUESTIONS.IDENTITY_CONDITIONING]: probeResult.identity,
      [FIVE_QUESTIONS.SPATIAL_POSE_DEPTH_CONTROL]: probeResult.spatial,
      [FIVE_QUESTIONS.RELATIONSHIP_CONTACT_TRANSLATION]: probeResult.contact,
    },
    conditioningChannelSupport: channelMatrix,
    translationPlan,
    resourceMeasurements: {
      ramBeforeLoadBytes: probeResult.load.ramBeforeLoadBytes ?? hardwareProfile.availableRamBytes,
      ramAfterLoadBytes: probeResult.load.ramAfterLoadBytes ?? NOT_AVAILABLE,
      ramAfterInferenceBytes: probeResult.inference.ramAfterInferenceBytes ?? NOT_AVAILABLE,
      processWorkingSetBytes: resourceSnapshot.processWorkingSetBytes,
      peakObservedMemoryBytes: probeResult.inference.peakObservedMemoryBytes ?? NOT_AVAILABLE,
      diskCacheSizeBytes: probeResult.diskUsageBytes ?? 0,
    },
    diagnostics: {
      diagnosticResolution: probeResult.inference.resolution || null,
      diagnosticDurationMs: probeResult.inference.durationMs ?? NOT_AVAILABLE,
      diagnosticOutputProduced: probeResult.diagnosticOutputProduced === true,
      recommendedUse: probeResult.recommendedUse || "qualification_only",
    },
    qualificationStatus,
    blockers: [...new Set([...(preDownload.blockers || []), ...(probeResult.blockers || [])])].sort(),
    productionExecutionEnabled: false,
    scene3ExecutionEnabled: false,
    candidate5GenerationEnabled: false,
    networkActivityForModelDownloads: 0,
    paidProviderCalls: 0,
    cloudInferenceCalls: 0,
    productionImageGenerations: 0,
    diagnosticLocalGenerations: probeResult.inference.pass ? 1 : 0,
    modelDownloads: probeResult.modelDownloaded === true ? 1 : 0,
  };

  validateLockedExecutionState(result);
  return result;
}

function createYimmaVisualRuntime() {
  function prepare(conditioningPackage) {
    validateConditioningPackage(conditioningPackage);
    const effectiveContacts = compileEffectiveContacts(conditioningPackage);
    return {
      conditioningPackage,
      effectiveContacts,
      productionExecutionEnabled: false,
      scene3ExecutionEnabled: false,
      candidate5GenerationEnabled: false,
    };
  }

  function qualifyAdapter(adapter, conditioningPackage, options = {}) {
    validateLocalVisualModelAdapter(adapter);
    assertPlainObject(options.hardwareProfile, "YIMMA_VISUAL_RUNTIME_HARDWARE_PROFILE");
    assertPlainObject(options.candidate, "YIMMA_VISUAL_RUNTIME_CANDIDATE");
    const prepared = prepare(conditioningPackage);
    const qualificationResult = createQualificationResult({
      candidate: options.candidate,
      adapter,
      conditioningPackage: prepared.conditioningPackage,
      hardwareProfile: options.hardwareProfile,
      effectiveContacts: prepared.effectiveContacts,
    });
    return {
      preparedExecution: prepared,
      qualificationResult,
    };
  }

  function execute(preparedExecution) {
    if (preparedExecution.productionExecutionEnabled === false) {
      throw new Error("LOCAL_VISUAL_RUNTIME_EXECUTION_LOCKED");
    }
    throw new Error("LOCAL_VISUAL_RUNTIME_EXECUTION_NOT_IMPLEMENTED");
  }

  function normalizeResult(rawResult) {
    return rawResult;
  }

  function explain(executionId) {
    return {
      executionId,
      productionExecutionEnabled: false,
      scene3ExecutionEnabled: false,
      candidate5GenerationEnabled: false,
    };
  }

  function summarizeQualification(results) {
    const qualified = results.find(
      (result) => result.qualificationStatus === QUALIFICATION_STATUSES.LOCAL_EXECUTOR_QUALIFIED
    );
    return {
      overallQualificationStatus: qualified
        ? OVERALL_RUNTIME_STATUSES.LOCAL_EXECUTOR_QUALIFIED
        : OVERALL_RUNTIME_STATUSES.NO_LOCAL_EXECUTOR_QUALIFIED,
      selectedFirstExecutorCandidateId: qualified ? qualified.candidateId : null,
      productionExecutionEnabled: false,
      scene3ExecutionEnabled: false,
      candidate5GenerationEnabled: false,
    };
  }

  return {
    prepare,
    qualifyAdapter,
    execute,
    normalizeResult,
    explain,
    summarizeQualification,
  };
}

module.exports = {
  createYimmaVisualRuntime,
};
