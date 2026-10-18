"use strict";

const assert = require("assert");
const crypto = require("crypto");
const fs = require("fs");
const path = require("path");
const { PATHS, EXPECTED, buildHelperThreePoseBrushingKinematics } = require("../../scripts/build-helper-three-pose-brushing-kinematics");
const ROOT = path.resolve(__dirname, "../..");
const abs = (value) => path.join(ROOT, value);
const sha256 = (value) => crypto.createHash("sha256").update(value).digest("hex");

async function runHelperThreePoseBrushingKinematicsTests() {
  const protectedKeys = ["assembly", "body", "upperArm", "rejectedMotion"];
  const before = Object.fromEntries(protectedKeys.map((key) => [key, sha256(fs.readFileSync(abs(PATHS[key])))]));
  assert.deepStrictEqual(before, Object.fromEntries(protectedKeys.map((key) => [key, EXPECTED[key]])));
  const first = await buildHelperThreePoseBrushingKinematics();
  const outputs = [PATHS.normalSheet, PATHS.diagnosticSheet, PATHS.review, PATHS.report];
  const hashes = outputs.map((item) => sha256(fs.readFileSync(abs(item))));
  const second = await buildHelperThreePoseBrushingKinematics();
  assert.deepStrictEqual(outputs.map((item) => sha256(fs.readFileSync(abs(item)))), hashes);
  assert.deepStrictEqual(Object.fromEntries(protectedKeys.map((key) => [key, sha256(fs.readFileSync(abs(PATHS[key])))])), before);
  assert.deepStrictEqual(first.poses.map((pose) => pose.id), ["START", "MID", "END"]);
  assert.ok(first.poses[0].bristleContactPoint.y < first.poses[1].bristleContactPoint.y);
  assert.ok(first.poses[1].bristleContactPoint.y < first.poses[2].bristleContactPoint.y);
  assert.strictEqual(first.progression.descending, true);
  assert.strictEqual(first.progression.hairSideConfined, true);
  for (const pose of first.poses) {
    assert.strictEqual(pose.elbowContinuity, true);
    assert.ok(pose.elbowOverlapPixelsAtPreviewResolution >= 20);
    assert.strictEqual(pose.shoulderConcealment, true);
    assert.strictEqual(pose.gripIntegrity, true);
    assert.ok(Object.values(pose.protectedRegions).every((value) => value === false));
    assert.strictEqual(pose.state, "AWAITING_HUMAN_BRUSHING_KINEMATICS_REVIEW");
  }
  assert.strictEqual(first.execution.mp4Generated, false);
  assert.strictEqual(first.execution.gifGenerated, false);
  assert.strictEqual(first.execution.videoGenerated, false);
  assert.strictEqual(first.execution.providerCalls, 0);
  assert.strictEqual(first.execution.openAiCalls, 0);
  assert.strictEqual(first.execution.productionRuntimeChanges, false);
  assert.strictEqual(first.execution.learningEpisodeTimelineModified, false);
  assert.strictEqual(first.execution.motionActionClipModified, false);
  assert.strictEqual(first.approval.motionApproved, false);
  assert.strictEqual(first.approval.productionEligible, false);
  assert.strictEqual(second.reportSha256, first.reportSha256);
  return first;
}

module.exports = { runHelperThreePoseBrushingKinematicsTests };
if (require.main === module) runHelperThreePoseBrushingKinematicsTests().then(() => console.log("Helper three-pose brushing kinematics tests PASS")).catch((error) => { console.error(error.stack || error); process.exit(1); });
