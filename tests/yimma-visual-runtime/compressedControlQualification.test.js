"use strict";
const assert = require("assert");
const {
  SAFETY_RESERVE_BYTES, OPTION, ADMISSION, assertReserve, classifyRealMemoryAdmission,
  assertResolvedLicense, assertPinnedRevision, assertQualificationOrder, assertInferenceAuthorized, validateControlPackageIntegrity, assertAbExecutionSpecsEquivalent, buildBlockedResult,
} = require("../../lib/yimma-visual-runtime/compressedControlQualification");

function run() {
  assert.strictEqual(SAFETY_RESERVE_BYTES, 536870912);
  assert.strictEqual(assertReserve(), SAFETY_RESERVE_BYTES);
  assert.throws(() => assertReserve(1), /IMMUTABLE/);
  assert.strictEqual(classifyRealMemoryAdmission(SAFETY_RESERVE_BYTES), ADMISSION.ADMITTED);
  assert.strictEqual(classifyRealMemoryAdmission(SAFETY_RESERVE_BYTES - 1), ADMISSION.REJECTED);
  assert.strictEqual(classifyRealMemoryAdmission(undefined), ADMISSION.UNKNOWN);
  assert.throws(() => assertResolvedLicense({ license: "UNKNOWN_REQUIRES_REVIEW" }), /LICENSE_UNRESOLVED/);
  assert.strictEqual(assertResolvedLicense({ license: "openrail" }), "openrail");
  assert.throws(() => assertPinnedRevision({ revision: "main" }), /NOT_PINNED/);
  assert.strictEqual(assertPinnedRevision({ revision: "a".repeat(40) }), "a".repeat(40));
  assert.deepStrictEqual(assertQualificationOrder([{ option: OPTION.A }, { option: OPTION.B }, { option: OPTION.C }]), [OPTION.A, OPTION.B, OPTION.C]);
  assert.throws(() => assertQualificationOrder([{ option: OPTION.B }]), /OPTION_A/);
  assert.throws(() => assertQualificationOrder([{ option: OPTION.A }, { option: OPTION.C }]), /OPTION_B/);
  const authorized = assertInferenceAuthorized({ baseRuntimePassed: true, packageIntegrity: "PACKAGE_INTEGRITY_PASS", loadResult: "PASS", compileResult: "PASS", availableAfterCompileBytes: SAFETY_RESERVE_BYTES, productionLocks: {}, identityConditioningEnabled: false });
  assert.strictEqual(authorized, true);
  assert.strictEqual(assertInferenceAuthorized({ baseRuntimePassed: true, packageIntegrity: "PACKAGE_INTEGRITY_PASS", loadResult: "PASS", compileResult: "PASS", availableAfterCompileBytes: SAFETY_RESERVE_BYTES - 1, productionLocks: {}, identityConditioningEnabled: false }), false);
  assert.deepStrictEqual(validateControlPackageIntegrity({ modelIndex: true, controlConfig: true, irXml: true, irBin: true, precision: "int8", baseModelRevision: "a".repeat(40) }).status, "PACKAGE_INTEGRITY_PASS");
  assert.deepStrictEqual(validateControlPackageIntegrity({ modelIndex: true }).missing, ["controlConfig", "irXml", "irBin", "precision", "baseModelRevision"]);
  const specification = { modelPackageId: "base", modelRevision: "r", backend: "openvino_gpu", device: "GPU", width: 256, height: 256, seed: 1, steps: 4, guidanceScale: 7, prompt: "generic" };
  assert.strictEqual(assertAbExecutionSpecsEquivalent(specification, { ...specification, controlHash: "pose" }), true);
  assert.throws(() => assertAbExecutionSpecsEquivalent(specification, { ...specification, seed: 2 }), /SPEC_MISMATCH:seed/);
  const result = buildBlockedResult({ baseMemoryBaseline: {}, translationStatus: {}, attempts: [{ option: OPTION.A }, { option: OPTION.B }, { option: OPTION.C }], blockers: ["X"], capabilities: {} });
  assert.strictEqual(result.realInferenceCount, 0);
  assert.strictEqual(result.identityConditioningEnabled, false);
  assert.strictEqual(result.productionExecutionEnabled, false);
  assert.strictEqual(result.status, "COMPRESSED_STRUCTURAL_CONTROL_PATH_BLOCKED");
  console.log("Compressed structural control qualification tests PASS");
}
if (require.main === module) run();
module.exports = { run };
