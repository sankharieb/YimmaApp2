"use strict";
const assert = require("assert");
const feasibility = require("../../lib/yimma-visual-runtime/loraTrainingFeasibility");
function probe(overrides = {}) { return { tensorRequiresGrad: true, forwardPassed: true, backwardPassed: true, gradientPresent: true, optimizerStepPassed: true, xpuSynchronized: true, ...overrides }; }
function run() {
  assert.equal(feasibility.MEMORY_RESERVE_BYTES, 536870912);
  assert.equal(feasibility.evaluateSyntheticProbe(probe()).passed, true); assert.equal(feasibility.evaluateSyntheticProbe(probe({ optimizerStepPassed: false })).passed, false);
  assert.equal(feasibility.classifyResolution({ resolution: 256, requiredTrainingStackEstablished: false }).status, "UNKNOWN");
  assert.equal(feasibility.classifyResolution({ resolution: 512, requiredTrainingStackEstablished: true, reserveMeasured: false }).status, "LIKELY_MEMORY_BLOCKED");
  assert.equal(feasibility.decideFinalStatus({ autogradPassed: true, syntheticLoraPassed: true, peftRequired: true, peftInstalled: false, trainingGraphMeasured: false, reservePassed: null, deviceLost: false }), feasibility.FINAL_STATUSES.UNRESOLVED);
  assert.equal(feasibility.decideFinalStatus({ autogradPassed: false, syntheticLoraPassed: false, peftRequired: true, peftInstalled: false, trainingGraphMeasured: false, reservePassed: null, deviceLost: false }), feasibility.FINAL_STATUSES.NOT_FEASIBLE);
  assert.equal(feasibility.decideFinalStatus({ autogradPassed: true, syntheticLoraPassed: true, peftRequired: false, peftInstalled: true, trainingGraphMeasured: true, reservePassed: true, deviceLost: false }), feasibility.FINAL_STATUSES.FEASIBLE);
  assert.throws(() => feasibility.assertSafety({ syntheticOptimizerSteps: 2, identityImagesUsed: false, yimmaImagesUsed: false, learnerImagesUsed: false, trainedLoraPersisted: false, memoryReserveBytes: 536870912 }), /MAXIMUM_ONE/);
  assert.throws(() => feasibility.assertSafety({ syntheticOptimizerSteps: 0, identityImagesUsed: true, yimmaImagesUsed: false, learnerImagesUsed: false, trainedLoraPersisted: false, memoryReserveBytes: 536870912 }), /IDENTITY_DATA/);
  assert.throws(() => feasibility.assertSafety({ syntheticOptimizerSteps: 0, identityImagesUsed: false, yimmaImagesUsed: false, learnerImagesUsed: false, trainedLoraPersisted: true, memoryReserveBytes: 536870912 }), /PERSISTENCE/);
  assert.equal(feasibility.assertSafety({ syntheticOptimizerSteps: 1, identityImagesUsed: false, yimmaImagesUsed: false, learnerImagesUsed: false, trainedLoraPersisted: false, memoryReserveBytes: 536870912 }), true);
  const contracts = feasibility.createFutureContracts(); assert.equal(contracts.dataset.status, "FUTURE_ONLY"); assert.equal(contracts.specification.unresolvedValues, "TO_BE_CALIBRATED");
  console.log("LoRA training feasibility tests PASS");
}
if (require.main === module) run(); module.exports = { run };
