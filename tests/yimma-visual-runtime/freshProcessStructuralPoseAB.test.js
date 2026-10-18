"use strict";
const assert = require("assert");
const proof = require("../../lib/yimma-visual-runtime/structuralPoseABProof");
const fresh = require("../../lib/yimma-visual-runtime/freshProcessStructuralPoseAB");
function run() { const request = proof.createRequest(); fresh.validateFreshRequest(request); assert.equal(fresh.executionEquivalence(request).equivalent, true); assert.equal(fresh.classifyResidency(444887040, 600000000), "SAME_PROCESS_RESIDENCY_PRESSURE_CONFIRMED"); assert.equal(fresh.memoryGain(600000000).freshProcessMemoryGainBytes, 155112960); assert.equal(request.identityConditioningEnabled, false); assert.equal(request.productionExecutionEnabled, false); assert.equal(proof.decide({ decodedPixelDifferenceCount: 1, meanAbsoluteDecodedPixelDifference: 15 }, true, true).controlPathActive, true); console.log("Fresh-process structural pose A/B tests PASS"); }
if (require.main === module) run(); module.exports = { run };
