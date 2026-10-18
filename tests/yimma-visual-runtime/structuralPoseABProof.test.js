"use strict";
const assert = require("assert");
const proof = require("../../lib/yimma-visual-runtime/structuralPoseABProof");
function run() {
  const request = proof.createRequest();
  assert.equal(request.meanAbsoluteDecodedPixelDifferenceThreshold, 15.0);
  assert.equal(request.memoryReserveBytes, 536870912);
  assert.equal(request.allowedInferenceCount, 2);
  assert.equal(request.identityConditioningEnabled, false);
  assert.equal(request.depthStatus, "DEFERRED_NOT_EXECUTED_6_4I_4");
  assert.equal(request.productionExecutionEnabled, false);
  assert.equal(proof.validateSpecs(request).executionDifferenceCount, 1);
  const changed = JSON.parse(JSON.stringify(request)); changed.controlledSpecification.prompt = "different";
  assert.throws(() => proof.validateSpecs(changed), /BEYOND_CONTROL/);
  assert.equal(proof.decide({ decodedPixelDifferenceCount: 1, meanAbsoluteDecodedPixelDifference: 15 }, true, true).controlPathActive, true);
  assert.equal(proof.decide({ decodedPixelDifferenceCount: 1, meanAbsoluteDecodedPixelDifference: 14.99 }, true, true).controlPathActive, false);
  assert.equal(proof.GENERIC_FIXTURE.keypoints.length, 10);
  console.log("Structural pose A/B proof tests PASS");
}
if (require.main === module) run();
module.exports = { run };
