"use strict";

const assert = require("assert");
const calibration = require("../../lib/yimma-visual-runtime/identityFidelityCalibration");

function expectThrow(callback, code) { assert.throws(callback, new RegExp(code)); }
function review(overrides = {}) { return { traitReview: Object.fromEntries(calibration.PROTECTED_TRAITS.map((trait) => [trait, "PASS"])), overallIdentityRecognizable: "PASS", unwantedIdentityDrift: "NONE", ...overrides }; }
function run() {
  assert.deepEqual(calibration.SCALES, [0.3, 0.5, 0.7]);
  assert.equal(calibration.assertScaleSet([0.3, 0.5, 0.7]), true);
  expectThrow(() => calibration.assertScaleSet([0.3, 0.5, 0.7, 0.8]), "IDENTITY_CALIBRATION_SCALE_SET_INVALID");
  assert.equal(calibration.assertPromptNoTraitLeakage("neutral studio portrait"), true);
  expectThrow(() => calibration.assertPromptNoTraitLeakage("round glasses"), "IDENTITY_CALIBRATION_PROMPT_TRAIT_LEAKAGE");
  const pending = calibration.createCandidateReview(0.3); assert.equal(pending.humanReviewStatus, "REQUIRED"); assert.equal(calibration.evaluateHumanReview(pending).gate2Passed, false);
  assert.equal(calibration.evaluateHumanReview(review()).gate2Passed, true);
  assert.equal(calibration.evaluateHumanReview(review({ unwantedIdentityDrift: "MAJOR" })).gate2Passed, false);
  assert.equal(calibration.evaluateHumanReview(review({ overallIdentityRecognizable: "FAIL" })).gate2Passed, false);
  assert.equal(calibration.evaluateHumanReview(review({ traitReview: { faceShape: "PASS", hairStyle: "PASS", hairColor: "PASS", roundGlasses: "PASS", blueOuterClothing: "PASS", yellowShirt: "UNCLEAR", facialProportions: "UNCLEAR" } })).gate2Passed, false);
  assert.equal(calibration.selectLowestPassing([{ scale: 0.7, gate2Passed: true }, { scale: 0.3, gate2Passed: true }]).scale, 0.3);
  assert.equal(calibration.selectLowestPassing([{ scale: 0.3, gate2Passed: false }]), null);
  console.log("Identity fidelity calibration tests PASS");
}
if (require.main === module) run(); module.exports = { run };
