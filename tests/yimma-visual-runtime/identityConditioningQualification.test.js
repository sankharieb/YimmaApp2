"use strict";

const assert = require("assert");
const identity = require("../../lib/yimma-visual-runtime/identityConditioningQualification");
const isolation = require("../../lib/yimma-visual-runtime/visualExecutionIsolationPolicy");
const { MAD_THRESHOLD, MEMORY_RESERVE_BYTES } = require("../../lib/yimma-visual-runtime/structuralPoseABProof");

function expectThrow(callback, code) {
  assert.throws(callback, new RegExp(code));
}

function run() {
  const reference = { sha256: "a".repeat(64), productionEligible: false, yimmaAsset: false, learnerAsset: false };
  const request = identity.createIdentityRequest(reference);
  assert.equal(request.meanAbsoluteDecodedPixelDifferenceThreshold, 15.0);
  assert.equal(request.memoryReserveBytes, 536870912);
  assert.equal(request.allowedInferenceCount, 2);
  assert.equal(request.structuralControlEnabled, false);
  assert.equal(request.productionExecutionEnabled, false);
  assert.equal(request.scene3ExecutionEnabled, false);
  assert.equal(request.candidate5GenerationEnabled, false);
  assert.equal(request.baselineSpecification.seed, request.conditionedSpecification.seed);
  assert.equal(request.baselineSpecification.prompt, request.conditionedSpecification.prompt);
  assert.equal(request.baselineSpecification.baseModelId, request.conditionedSpecification.baseModelId);
  assert.equal(identity.executionEquivalence(request).equivalent, true);
  assert.equal(identity.validateIdentityRequest(request), true);
  expectThrow(() => identity.validateIdentityRequest({ ...request, memoryReserveBytes: MEMORY_RESERVE_BYTES - 1 }), "IDENTITY_AB_RESERVE_INVALID");
  expectThrow(() => identity.validateIdentityRequest({ ...request, meanAbsoluteDecodedPixelDifferenceThreshold: MAD_THRESHOLD - 1 }), "IDENTITY_AB_THRESHOLD_INVALID");
  assert.equal(isolation.getVisualExecutionIsolationPolicy().mode, isolation.POLICY.FRESH_PROCESS_REQUIRED);
  expectThrow(() => isolation.requireFreshVisualWorker({ workerPid: 12, previousHeavyInferenceInProcess: true, isolationEvidence: { freshProcess: true } }), "HEAVY_VISUAL_EXECUTION_REQUIRES_FRESH_PROCESS");
  expectThrow(() => isolation.requireFreshVisualWorker({ workerPid: 12, previousHeavyInferenceInProcess: false, isolationEvidence: null }), "HEAVY_VISUAL_EXECUTION_REQUIRES_FRESH_PROCESS");
  assert.equal(isolation.requireFreshVisualWorker({ workerPid: 12, previousHeavyInferenceInProcess: false, isolationEvidence: { freshProcess: true } }).mode, isolation.POLICY.FRESH_PROCESS_REQUIRED);
  const active = identity.evaluateMachineGate({ baselineValid: true, conditionedValid: true, equivalence: true, mad: 15.0 });
  assert.equal(active.identityPathActive, true);
  const inactive = identity.evaluateMachineGate({ baselineValid: true, conditionedValid: true, equivalence: true, mad: 14.9 });
  assert.equal(inactive.identityPathActive, false);
  const human = identity.createHumanReview();
  assert.equal(human.identityHumanReviewStatus, "REQUIRED");
  assert(Object.values(human.traitReview).every((result) => result === "UNCLEAR"));
  assert.equal(human.identityPreservationResult, "REQUIRES_HUMAN_REVIEW");
  console.log("Identity conditioning qualification tests PASS");
}

if (require.main === module) run();
module.exports = { run };
