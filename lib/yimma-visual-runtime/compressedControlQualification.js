"use strict";

const SAFETY_RESERVE_BYTES = 536870912;

const OPTION = Object.freeze({ A: "OPTION_A_OFFICIAL_OPENVINO_INT8", B: "OPTION_B_LOCAL_INT8_CONVERSION", C: "OPTION_C_LOCAL_INT4_CONVERSION" });
const ADMISSION = Object.freeze({ ADMITTED: "COMPRESSED_CONTROL_MEMORY_ADMITTED", REJECTED: "COMPRESSED_CONTROL_MEMORY_REJECTED", UNKNOWN: "COMPRESSED_CONTROL_MEMORY_UNKNOWN" });

function assertReserve(reserveBytes = SAFETY_RESERVE_BYTES) {
  if (reserveBytes !== SAFETY_RESERVE_BYTES) throw new Error("CONTROL_SAFETY_RESERVE_IS_IMMUTABLE");
  return reserveBytes;
}

function classifyRealMemoryAdmission(availableBytes, reserveBytes = SAFETY_RESERVE_BYTES) {
  assertReserve(reserveBytes);
  if (!Number.isFinite(availableBytes)) return ADMISSION.UNKNOWN;
  return availableBytes >= reserveBytes ? ADMISSION.ADMITTED : ADMISSION.REJECTED;
}

function assertResolvedLicense(candidate) {
  if (!candidate?.license || candidate.license === "UNKNOWN_REQUIRES_REVIEW") {
    throw new Error("CONTROL_MODEL_LICENSE_UNRESOLVED");
  }
  return candidate.license;
}

function assertPinnedRevision(candidate) {
  if (!candidate?.revision || candidate.revision === "main") throw new Error("CONTROL_MODEL_REVISION_NOT_PINNED");
  return candidate.revision;
}

function assertQualificationOrder(attempts) {
  const sequence = (attempts || []).map((entry) => entry.option);
  const indexes = Object.fromEntries(Object.values(OPTION).map((option) => [option, sequence.indexOf(option)]));
  if (indexes[OPTION.B] >= 0 && indexes[OPTION.A] < 0) throw new Error("OPTION_A_MUST_BE_EVALUATED_BEFORE_OPTION_B");
  if (indexes[OPTION.C] >= 0 && (indexes[OPTION.A] < 0 || indexes[OPTION.B] < 0)) throw new Error("OPTION_B_MUST_BE_EVALUATED_BEFORE_OPTION_C");
  return sequence;
}

function assertInferenceAuthorized({ baseRuntimePassed, packageIntegrity, loadResult, compileResult, availableAfterCompileBytes, productionLocks, identityConditioningEnabled, realInferenceCount = 0 }) {
  if (realInferenceCount !== 0) throw new Error("INFERENCE_ALREADY_EXECUTED_BEFORE_AUTHORIZATION");
  if (!baseRuntimePassed || packageIntegrity !== "PACKAGE_INTEGRITY_PASS" || loadResult !== "PASS" || compileResult !== "PASS") return false;
  if (classifyRealMemoryAdmission(availableAfterCompileBytes) !== ADMISSION.ADMITTED) return false;
  if (identityConditioningEnabled || productionLocks?.productionExecutionEnabled || productionLocks?.scene3ExecutionEnabled || productionLocks?.candidate5GenerationEnabled) return false;
  return true;
}

function validateControlPackageIntegrity(manifest) {
  const required = ["modelIndex", "controlConfig", "irXml", "irBin", "precision", "baseModelRevision"];
  const missing = required.filter((field) => !manifest?.[field]);
  return {
    status: missing.length === 0 ? "PACKAGE_INTEGRITY_PASS" : "PACKAGE_INTEGRITY_FAIL",
    missing,
  };
}

function assertAbExecutionSpecsEquivalent(baseline, controlled) {
  const fields = ["modelPackageId", "modelRevision", "backend", "device", "width", "height", "seed", "steps", "guidanceScale", "prompt"];
  const differences = fields.filter((field) => baseline?.[field] !== controlled?.[field]);
  if (differences.length > 0) throw new Error(`AB_EXECUTION_SPEC_MISMATCH:${differences.join(",")}`);
  return true;
}

function buildBlockedResult({ baseMemoryBaseline, translationStatus, attempts, blockers, capabilities }) {
  assertQualificationOrder(attempts);
  return {
    contractName: "CompressedControlQualificationResult",
    schemaVersion: "1.0.0",
    status: "COMPRESSED_STRUCTURAL_CONTROL_PATH_BLOCKED",
    safetyReserveBytes: SAFETY_RESERVE_BYTES,
    safetyReserveModified: false,
    packageSizeUsedAsRuntimeMemoryProof: false,
    baseMemoryBaseline,
    attempts,
    capabilities,
    selectedCompressedControlModel: null,
    qualifiedForNonProductionDiagnostic: false,
    abInferenceAuthorized: false,
    realInferenceCount: 0,
    controlPathActive: false,
    controlVisualQuality: "NOT_EVALUATED",
    translationStatus,
    identityConditioningStatus: "OUT_OF_SCOPE_6_4I_1",
    identityConditioningEnabled: false,
    productionExecutionEnabled: false,
    scene3ExecutionEnabled: false,
    candidate5GenerationEnabled: false,
    candidate5Exists: false,
    approvedProductionFrameCreated: false,
    cloudInferenceCalls: 0,
    paidProviderCalls: 0,
    networkCalls: 0,
    localInferenceCalls: 0,
    blockers: [...new Set(blockers)],
  };
}

module.exports = {
  SAFETY_RESERVE_BYTES,
  OPTION,
  ADMISSION,
  assertReserve,
  classifyRealMemoryAdmission,
  assertResolvedLicense,
  assertPinnedRevision,
  assertQualificationOrder,
  assertInferenceAuthorized,
  validateControlPackageIntegrity,
  assertAbExecutionSpecsEquivalent,
  buildBlockedResult,
};
