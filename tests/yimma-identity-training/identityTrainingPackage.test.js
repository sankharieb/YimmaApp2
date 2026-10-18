"use strict";

const assert = require("assert");
const training = require("../../lib/yimma-identity-training/identityTrainingPackage");

function validSpec() { return { ...training.buildPackage({ projectRoot: require("path").resolve(__dirname, "..", "..") }).specification }; }
function run() {
  assert.equal(training.eligibilityFromReview({ status: "REJECTED" }), false);
  assert.equal(training.eligibilityFromReview({ status: "PENDING" }), false);
  assert.equal(training.eligibilityFromReview({ status: "APPROVED" }), true);
  const one = [{ assetId: "a", sourcePath: "assets/a.png", sha256: "x", width: 1, height: 1, backgroundType: "transparent", viewAngle: "front", pose: "idle", expression: "neutral", trainingEligible: true, characterBibleReview: { status: "APPROVED" }, caption: `${training.TRIGGER_WORD}, test` }];
  assert.equal(training.effectiveManifest(one).datasetHash, training.effectiveManifest([...one]).datasetHash);
  assert.equal(training.validateCaptions(one).valid, true);
  assert.equal(training.validateCaptions([{ ...one[0], caption: "missing trigger" }]).valid, false);
  assert.throws(() => training.validateTrainingBounds({ ...validSpec(), baseModelRevision: "wrong" }), /BASE_MODEL_REVISION_IMMUTABLE/);
  assert.throws(() => training.validateTrainingBounds({ ...validSpec(), rank: 16 }), /LORA_RANK_OUT_OF_BOUNDS/);
  assert.throws(() => training.validateTrainingBounds({ ...validSpec(), trainingSteps: { minimum: 999, maximum: 2000 } }), /LORA_TRAINING_STEPS_OUT_OF_BOUNDS/);
  assert.throws(() => training.validateOutputContract({ format: "safetensors", weightSizeBytes: training.MAX_OUTPUT_SIZE_BYTES + 1 }), /OUTPUT_CONTRACT_SIZE_EXCEEDED/);
  const authorization = training.defaultAuthorization();
  assert.equal(authorization.trainingExecutionEnabled, false);
  assert.throws(() => training.assertTrainingAuthorization(authorization), /YIMMA_IDENTITY_TRAINING_NOT_AUTHORIZED/);
  const packageResult = training.buildPackage({ projectRoot: require("path").resolve(__dirname, "..", "..") });
  assert.equal(packageResult.finalStatus, "YIMMA_IDENTITY_TRAINING_PACKAGE_BLOCKED");
  assert.equal(packageResult.manifest.effectiveImageCount, 0);
  assert.equal(packageResult.candidates.length, 20);
  console.log("Yimma identity training package tests PASS");
}
if (require.main === module) run();
module.exports = { run };
