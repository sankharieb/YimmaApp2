"use strict";

const { compileEffectiveContacts } = require("../visual-synthesis-conditioning/effectiveContactCompiler");
const {
  CHANNEL_SUPPORT,
  PRE_DOWNLOAD_STATUSES,
  QUALIFICATION_STATUSES,
  OVERALL_RUNTIME_STATUSES,
  FIVE_QUESTIONS,
  NOT_AVAILABLE,
} = require("./localExecutorCapability");
const { validateLocalVisualModelAdapter, createLocalVisualModelAdapter } = require("./localVisualModelAdapter");
const { createTranslationPlan } = require("./conditioningTranslation");
const { collectHardwareProfile, collectHostInspection } = require("./runtimeDiagnostics");
const { createResourceSnapshot } = require("./runtimeResourceMonitor");
const { validateLockedExecutionState } = require("./runtimeResultValidation");
const { createYimmaVisualRuntime } = require("./yimmaVisualRuntime");
const { resolveVisualRuntimePython, runPythonJsonScript } = require("./pythonRuntimeBridge");
const { PYTORCH_WINDOWS_MIN_DRIVER, compareVersionStrings, selectIntelBackend, probeSelectedIntelBackend } = require("./intelBackendProbe");
const { buildSd15CandidateReview } = require("./sd15CandidateMetadata");
const { scanRuntimeSafety } = require("./runtimeSafetyScan");
const { checkOpenVinoDiffusionPackage } = require("./openvinoDiffusionPackageIntegrity");
const { ROOT_CAUSE_CONFIDENCE, createComponentDiagnosticResult, classifyCompileDiagnostic } = require("./componentCompileDiagnostic");
const {
  MEMORY_HEADROOM,
  PROCESS_SURVIVAL,
  classifyResidencyMemory,
  classifyProcessSurvival,
  createPipelineResidencyDiagnosticResult,
  classifyPipelineDiagnostic,
} = require("./pipelineResidencyDiagnostic");
const {
  stableJson,
  createEnvironmentFingerprint,
  createLaunchConfigurationFingerprint,
  configurationDiff,
  classifyBoundaryResult,
  classifyLaunchConclusion,
  validateEvidenceIndex,
  createControlledDeltaResult,
  classifySemanticEquivalence,
  createHistoricalFailureDisposition,
} = require("./launchConfigurationFingerprint");
const {
  executionSpecification,
  executionSpecificationHash,
  validateDiagnosticRequest,
  isDiagnosticPathExcludedFromProduction,
  assertSingleInferenceAllowed,
} = require("./localDiagnosticInference");
const { createSd15OpenVinoControlAdapter } = require("./sd15OpenVinoControlAdapter");
const { CHANNELS: STRUCTURED_CONTROL_CHANNELS, CONTROL_STATUS, translateControlPackage } = require("./structuredControlTranslation");
const { MEMORY_ADMISSION, classifyMemoryAdmission, compareDecodedPixels, createAbExecutionSpecification, assertAtMostTwoDiagnosticGenerations, buildQualificationResult } = require("./controlQualification");
const { SAFETY_RESERVE_BYTES, OPTION: COMPRESSED_CONTROL_OPTION, ADMISSION: COMPRESSED_CONTROL_ADMISSION, assertReserve: assertCompressedControlReserve, classifyRealMemoryAdmission, assertResolvedLicense: assertCompressedControlLicense, assertPinnedRevision: assertCompressedControlRevision, assertQualificationOrder, assertInferenceAuthorized, validateControlPackageIntegrity, assertAbExecutionSpecsEquivalent, buildBlockedResult: buildCompressedControlBlockedResult } = require("./compressedControlQualification");
const { EXECUTION_STATUS: STRUCTURAL_EXECUTION_STATUS, CHANNEL_MAPPING: STRUCTURAL_EXECUTION_CHANNEL_MAPPING, createStructuralControlExecutionAdapter } = require("./structuralControlExecutionAdapter");
const { XPU_STATUS, classifyXpuProbe, createSd15XpuControlNetAdapter } = require("./xpuControlNetProbe");

module.exports = {
  ...require("./visualExecutionIsolationPolicy"),
  ...require("./identityConditioningQualification"),
  ...require("./identityFidelityCalibration"),
  ...require("./loraIdentityQualification"),
  ...require("./loraTrainingFeasibility"),
  ...require("./loraTrainingGraphQualification"),
  ...require("./directReferenceIdentityQualification"),
  ...require("./freshProcessStructuralPoseAB"),
  ...require("./structuralPoseABProof"),
  compileEffectiveContacts,
  CHANNEL_SUPPORT,
  PRE_DOWNLOAD_STATUSES,
  QUALIFICATION_STATUSES,
  OVERALL_RUNTIME_STATUSES,
  FIVE_QUESTIONS,
  NOT_AVAILABLE,
  validateLocalVisualModelAdapter,
  createLocalVisualModelAdapter,
  createTranslationPlan,
  collectHostInspection,
  collectHardwareProfile,
  createResourceSnapshot,
  validateLockedExecutionState,
  createYimmaVisualRuntime,
  resolveVisualRuntimePython,
  runPythonJsonScript,
  PYTORCH_WINDOWS_MIN_DRIVER,
  compareVersionStrings,
  selectIntelBackend,
  probeSelectedIntelBackend,
  buildSd15CandidateReview,
  scanRuntimeSafety,
  checkOpenVinoDiffusionPackage,
  ROOT_CAUSE_CONFIDENCE,
  createComponentDiagnosticResult,
  classifyCompileDiagnostic,
  MEMORY_HEADROOM,
  PROCESS_SURVIVAL,
  classifyResidencyMemory,
  classifyProcessSurvival,
  createPipelineResidencyDiagnosticResult,
  classifyPipelineDiagnostic,
  stableJson,
  createEnvironmentFingerprint,
  createLaunchConfigurationFingerprint,
  configurationDiff,
  classifyBoundaryResult,
  classifyLaunchConclusion,
  validateEvidenceIndex,
  createControlledDeltaResult,
  classifySemanticEquivalence,
  createHistoricalFailureDisposition,
  executionSpecification,
  executionSpecificationHash,
  validateDiagnosticRequest,
  isDiagnosticPathExcludedFromProduction,
  assertSingleInferenceAllowed,
  createSd15OpenVinoControlAdapter,
  STRUCTURED_CONTROL_CHANNELS,
  CONTROL_STATUS,
  translateControlPackage,
  MEMORY_ADMISSION,
  classifyMemoryAdmission,
  compareDecodedPixels,
  createAbExecutionSpecification,
  assertAtMostTwoDiagnosticGenerations,
  buildQualificationResult,
  SAFETY_RESERVE_BYTES,
  COMPRESSED_CONTROL_OPTION,
  COMPRESSED_CONTROL_ADMISSION,
  assertCompressedControlReserve,
  classifyRealMemoryAdmission,
  assertCompressedControlLicense,
  assertCompressedControlRevision,
  assertQualificationOrder,
  assertInferenceAuthorized,
  validateControlPackageIntegrity,
  assertAbExecutionSpecsEquivalent,
  buildCompressedControlBlockedResult,
  STRUCTURAL_EXECUTION_STATUS,
  STRUCTURAL_EXECUTION_CHANNEL_MAPPING,
  createStructuralControlExecutionAdapter,
  XPU_STATUS,
  classifyXpuProbe,
  createSd15XpuControlNetAdapter,
};
