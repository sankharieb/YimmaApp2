"use strict";
const assert = require("assert"); const graph = require("../../lib/yimma-visual-runtime/loraTrainingGraphQualification");
function probe(overrides = {}) { return { peftIntegrationPassed: true, adapterInjectionPassed: true, forwardPassed: true, backwardPassed: true, optimizerStepPassed: true, reservePassed: true, deviceLost: false, ...overrides }; }
function run() {
  assert.equal(graph.classifyGraphProbe(probe()).status, "LOCAL_LORA_TRAINING_FEASIBLE"); assert.equal(graph.classifyGraphProbe(probe({ deviceLost: true })).blocker, "BACKWARD_DEVICE_LOST"); assert.equal(graph.classifyGraphProbe(probe({ reservePassed: false })).blocker, "TRAINING_MEMORY_RESERVE_VIOLATED");
  assert.equal(graph.classifyGraphProbe(probe({ dependencyOnly: true })).status, "LOCAL_LORA_TRAINING_FEASIBILITY_UNRESOLVED");
  assert.deepEqual(graph.classifyHigherResolutions({ probe256Passed: false, reservePassed: false }).map((entry) => entry.status), ["NOT_FEASIBLE_GIVEN_256_FAILURE", "NOT_FEASIBLE_GIVEN_256_FAILURE"]);
  assert.equal(graph.assertGraphSafety({ syntheticOptimizerSteps: 1, identityImagesUsed: false, yimmaImagesUsed: false, learnerImagesUsed: false, genericIdentityImagesUsed: false, trainedLoraPersisted: false, memoryReserveBytes: 536870912 }), true);
  assert.throws(() => graph.assertGraphSafety({ syntheticOptimizerSteps: 2, identityImagesUsed: false, yimmaImagesUsed: false, learnerImagesUsed: false, genericIdentityImagesUsed: false, trainedLoraPersisted: false, memoryReserveBytes: 536870912 }), /ONE_STEP/);
  assert.throws(() => graph.assertGraphSafety({ syntheticOptimizerSteps: 1, identityImagesUsed: false, yimmaImagesUsed: false, learnerImagesUsed: false, genericIdentityImagesUsed: true, trainedLoraPersisted: false, memoryReserveBytes: 536870912 }), /IDENTITY_INPUT/);
  console.log("LoRA training graph qualification tests PASS");
}
if (require.main === module) run(); module.exports = { run };
