"use strict";

const assert = require("assert");
const crypto = require("crypto");
const fs = require("fs");
const path = require("path");
const sharp = require("sharp");
const { validateMotionAssetPackage } = require("../../lib/motion-assets");
const { PATHS, EXPECTED, buildHelperArmOptionAAssets } = require("../../scripts/build-helper-arm-option-a-assets");

const ROOT = path.resolve(__dirname, "../..");
function absolute(relativePath) { return path.join(ROOT, relativePath); }
function sha256(value) { return crypto.createHash("sha256").update(value).digest("hex"); }

async function runHelperArmOptionATests() {
  const registryBefore = sha256(fs.readFileSync(absolute("assets/yimma-studio/asset-registry.json")));
  const first = await buildHelperArmOptionAAssets();
  const deterministicPaths = [PATHS.body, PATHS.upperArm, PATHS.forearm, PATHS.recomposed, PATHS.comparison, PATHS.difference, PATHS.package, PATHS.report, PATHS.approval];
  const hashes = deterministicPaths.map((item) => sha256(fs.readFileSync(absolute(item))));
  const second = await buildHelperArmOptionAAssets();
  assert.deepStrictEqual(deterministicPaths.map((item) => sha256(fs.readFileSync(absolute(item)))), hashes, "candidate outputs must be deterministic");
  assert.strictEqual(first.cleanup.disconnectedComponentsRemoved, 8);
  assert.strictEqual(first.cleanup.residualPixelsRemoved, 153);
  assert.strictEqual(first.cleanup.unexpectedChangesIntroduced, 0);
  assert.strictEqual(first.verification.upperArmSourceSubset, true);
  assert.strictEqual(first.verification.forearmSourceSubset, true);
  assert.strictEqual(first.verification.handBackShaUnchanged, true);
  assert.strictEqual(first.verification.handFrontShaUnchanged, true);
  assert.strictEqual(first.verification.brushShaUnchanged, true);
  assert.strictEqual(first.verification.providerCalls, 0);
  assert.strictEqual(first.approval.state, "APPROVED_FOR_MOTION");
  assert.strictEqual(first.approval.productionEligible, false);
  assert.strictEqual(first.registryMutated, false);
  assert.strictEqual(second.registryMutated, false);
  assert.strictEqual(sha256(fs.readFileSync(absolute("assets/yimma-studio/asset-registry.json"))), registryBefore);
  assert.strictEqual(sha256(fs.readFileSync(absolute(PATHS.source))), EXPECTED.source);
  assert.strictEqual(sha256(fs.readFileSync(absolute(PATHS.handBack))), EXPECTED.handBack);
  assert.strictEqual(sha256(fs.readFileSync(absolute(PATHS.handFront))), EXPECTED.handFront);
  assert.strictEqual(sha256(fs.readFileSync(absolute(PATHS.brush))), EXPECTED.brush);
  const packageValue = JSON.parse(fs.readFileSync(absolute(PATHS.package), "utf8"));
  assert.deepStrictEqual(JSON.parse(JSON.stringify(packageValue)), packageValue);
  assert.strictEqual(validateMotionAssetPackage(packageValue).valid, true);
  assert.strictEqual(packageValue.approval.state, "APPROVED_FOR_MOTION");
  assert(packageValue.layers.every((layer) => layer.productionEligibility.motionApproved === true && layer.productionEligibility.humanApprovalRecordId));
  assert(packageValue.supportedActions.every((action) => action.status === "BLOCKED"));
  for (const relativePath of [PATHS.body, PATHS.upperArm, PATHS.forearm]) {
    const metadata = await sharp(absolute(relativePath)).metadata();
    assert.strictEqual(metadata.width, 1024); assert.strictEqual(metadata.height, 1536); assert.strictEqual(metadata.hasAlpha, true);
  }
  assert.strictEqual(first.recomposition.faceHairTorsoLegsMateriallyIdentical, true);
  assert.strictEqual(first.recomposition.materialDifferencesRestrictedToExtractionSeamsOrHumanEditedBoundary, true);
  return { first, deterministicOutputHashes: hashes };
}

module.exports = { runHelperArmOptionATests };
if (require.main === module) runHelperArmOptionATests().then(() => console.log("Helper arm Option A asset tests PASS")).catch((error) => { console.error(error.stack || error); process.exit(1); });
