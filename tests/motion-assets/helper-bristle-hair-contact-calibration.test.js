"use strict";

const assert = require("assert");
const crypto = require("crypto");
const fs = require("fs");
const path = require("path");
const { PATHS, EXPECTED, CANDIDATES, buildHelperBristleHairContactCalibration } = require("../../scripts/build-helper-bristle-hair-contact-calibration");

const ROOT = path.resolve(__dirname, "../..");
const abs = (value) => path.join(ROOT, value);
const sha256 = (value) => crypto.createHash("sha256").update(value).digest("hex");

async function runHelperBristleHairContactCalibrationTests() {
  const protectedKeys = ["assembly", "body", "upperArm", "rejectedMotion"];
  const before = Object.fromEntries(protectedKeys.map((key) => [key, sha256(fs.readFileSync(abs(PATHS[key])))]));
  assert.deepStrictEqual(before, Object.fromEntries(protectedKeys.map((key) => [key, EXPECTED[key]])));
  const first = await buildHelperBristleHairContactCalibration();
  const outputs = [PATHS.fullBodySheet, PATHS.closeUpSheet, PATHS.diagnostic, PATHS.review, PATHS.report];
  const firstHashes = outputs.map((item) => sha256(fs.readFileSync(abs(item))));
  const second = await buildHelperBristleHairContactCalibration();
  assert.deepStrictEqual(outputs.map((item) => sha256(fs.readFileSync(abs(item)))), firstHashes);
  assert.deepStrictEqual(Object.fromEntries(protectedKeys.map((key) => [key, sha256(fs.readFileSync(abs(PATHS[key])))])), before);
  assert.strictEqual(first.candidates.length, 9);
  assert.deepStrictEqual(first.candidates.map((item) => item.id), CANDIDATES.map((item) => item.id));
  assert.ok(first.bristleContactEdge.sourcePoint.x > 800);
  assert.strictEqual(first.bristleContactEdge.brushCenterUsed, false);
  assert.strictEqual(first.bristleContactEdge.handleAnchorUsed, false);
  for (const candidate of first.candidates) {
    assert.strictEqual(candidate.rotationFromApprovedBaselineDegrees, 0);
    assert.strictEqual(candidate.faceIntersection, false);
    assert.strictEqual(candidate.eyeIntersection, false);
    assert.strictEqual(candidate.earIntersection, false);
    assert.strictEqual(candidate.elbowConnectionMaintained, true);
    assert.ok(candidate.elbowOverlapPixelsAtPreviewResolution >= 20);
    assert.strictEqual(candidate.shoulderConcealmentMaintained, true);
    assert.strictEqual(candidate.gripUnchanged, true);
    assert.strictEqual(candidate.state, "AWAITING_HUMAN_BRISTLE_CONTACT_REVIEW");
  }
  assert.strictEqual(first.execution.mp4Generated, false);
  assert.strictEqual(first.execution.motionKeyframesGenerated, false);
  assert.strictEqual(first.execution.providerCalls, 0);
  assert.strictEqual(first.execution.openAiCalls, 0);
  assert.strictEqual(first.execution.productionRuntimeChanges, false);
  assert.strictEqual(first.execution.motionActionClipModified, false);
  assert.strictEqual(first.approval.candidatesApproved.length, 0);
  assert.strictEqual(first.approval.previousMotionState, "REJECTED_BY_HUMAN_MOTION_REVIEW");
  assert.strictEqual(second.reportSha256, first.reportSha256);
  return first;
}

module.exports = { runHelperBristleHairContactCalibrationTests };
if (require.main === module) runHelperBristleHairContactCalibrationTests().then(() => console.log("Helper bristle-to-hair contact calibration tests PASS")).catch((error) => { console.error(error.stack || error); process.exit(1); });
