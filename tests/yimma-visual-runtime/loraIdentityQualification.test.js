"use strict";

const assert = require("assert");
const qualification = require("../../lib/yimma-visual-runtime/loraIdentityQualification");

function source(overrides = {}) { return { repository: "example/generic-person-lora", publisher: "Example", revision: "abc123", license: "apache-2.0", weightFilename: "generic.safetensors", baseModelFamily: "stable-diffusion-v1-5", diffusersCompatibility: "SUPPORTED", localInferencePermission: true, licenseResolved: true, identityPurpose: true, ...overrides }; }
function review(overrides = {}) { return { identityHumanReviewStatus: "COMPLETED", traitReview: Object.fromEntries(qualification.PROTECTED_TRAITS.map((trait) => [trait, "PASS"])), overallIdentityRecognizable: "PASS", unwantedIdentityDrift: "NONE", ...overrides }; }
function run() {
  assert.equal(qualification.RETIRED_IP_ADAPTER.status, "RETIRED_FOR_CURRENT_HARDWARE_STACK");
  assert.equal(qualification.validateSourceReview(source()).pass, true);
  assert.equal(qualification.validateSourceReview(source({ licenseResolved: false })).blocker, "NO_SUITABLE_PRETRAINED_GENERIC_IDENTITY_LORA");
  const request = qualification.createExecutionRequest(source());
  assert.equal(request.memoryReserveBytes, 536870912); assert.equal(request.meanAbsoluteDecodedPixelDifferenceThreshold, 15);
  assert.equal(request.structuralControlEnabled, false); assert.equal(request.yimmaAssetsUsed, false); assert.equal(request.learnerAssetsUsed, false); assert.equal(request.candidate5GenerationEnabled, false); assert.equal(request.productionExecutionEnabled, false);
  assert.equal(qualification.assertGateOrder({ sourcePass: true, gate0Pass: true, gate1Pass: true, gate2Status: "REQUIRED" }), true);
  assert.throws(() => qualification.assertGateOrder({ sourcePass: false, gate0Pass: true, gate1Pass: false, gate2Status: "NOT_RUN" }), /LORA_SOURCE_GATE_MUST_PRECEDE_EXECUTION/);
  assert.throws(() => qualification.assertGateOrder({ sourcePass: true, gate0Pass: false, gate1Pass: true, gate2Status: "NOT_RUN" }), /LORA_GATE0_MUST_PRECEDE_GATE1/);
  assert.equal(qualification.evaluateGate0({ apiSupported: true, sourcePass: true, loadOnlyPassed: true, reserveBytes: 536870912, executionProbePassed: true, pngValid: true, deviceLost: false, freshProcess: true }).gate0Passed, true);
  assert.equal(qualification.evaluateGate0({ apiSupported: true, sourcePass: true, loadOnlyPassed: true, reserveBytes: 536870912, executionProbePassed: true, pngValid: true, deviceLost: true, freshProcess: true }).gate0Passed, false);
  assert.equal(qualification.evaluateGate0({ apiSupported: true, sourcePass: true, loadOnlyPassed: true, reserveBytes: 536870911, executionProbePassed: true, pngValid: true, deviceLost: false, freshProcess: true }).gate0Passed, false);
  assert.equal(qualification.evaluateGate1({ baselinePngValid: true, loraPngValid: true, meanAbsoluteDecodedPixelDifference: 15 }).identityPathActive, true);
  assert.equal(qualification.evaluateGate1({ baselinePngValid: true, loraPngValid: true, meanAbsoluteDecodedPixelDifference: 14.99 }).identityPathActive, false);
  assert.equal(qualification.evaluateHumanReview(review()).gate2Passed, true);
  assert.equal(qualification.evaluateHumanReview(review({ unwantedIdentityDrift: "MAJOR" })).gate2Passed, false);
  assert.equal(qualification.evaluateHumanReview(review({ traitReview: { faceShape: "PASS", hairStyle: "PASS", hairColor: "PASS", roundGlasses: "PASS", blueOuterClothing: "PASS", yellowShirt: "UNCLEAR", facialProportions: "UNCLEAR" } })).gate2Passed, false);
  assert.equal(qualification.decideFinalStatus({ sourcePass: false, gate0Pass: false, gate1Pass: false, humanReview: review() }), qualification.FINAL_STATUSES.BLOCKED);
  assert.equal(qualification.decideFinalStatus({ sourcePass: true, gate0Pass: true, gate1Pass: true, humanReview: { ...review(), identityHumanReviewStatus: "REQUIRED" } }), qualification.FINAL_STATUSES.REVIEW);
  assert.equal(qualification.decideFinalStatus({ sourcePass: true, gate0Pass: true, gate1Pass: true, humanReview: review() }), qualification.FINAL_STATUSES.QUALIFIED);
  console.log("LoRA identity qualification tests PASS");
}
if (require.main === module) run(); module.exports = { run };
