"use strict";

const assert = require("assert");
const crypto = require("crypto");
const fs = require("fs");
const path = require("path");
const sharp = require("sharp");
const { APPROVAL_STATE, PATHS, EXPECTED, buildHelperBrushGripCandidateAlPreview } = require("../../scripts/build-helper-brush-grip-candidate-al-preview");

const ROOT = path.resolve(__dirname, "../..");
const absolute = (value) => path.join(ROOT, value);
const sha256 = (value) => crypto.createHash("sha256").update(value).digest("hex");

async function runCandidateAlPreviewTests() {
  const protectedPaths = [PATHS.motionVideo, PATHS.motionClip];
  const before = protectedPaths.map((item) => ({ sha256: sha256(fs.readFileSync(absolute(item))), mtimeMs: fs.statSync(absolute(item)).mtimeMs }));
  const first = await buildHelperBrushGripCandidateAlPreview();
  const outputHashes = [PATHS.fullBody, PATHS.closeup, PATHS.approval, PATHS.report].map((item) => sha256(fs.readFileSync(absolute(item))));
  const second = await buildHelperBrushGripCandidateAlPreview();
  assert.deepStrictEqual([PATHS.fullBody, PATHS.closeup, PATHS.approval, PATHS.report].map((item) => sha256(fs.readFileSync(absolute(item)))), outputHashes);
  assert.deepStrictEqual(protectedPaths.map((item) => ({ sha256: sha256(fs.readFileSync(absolute(item))), mtimeMs: fs.statSync(absolute(item)).mtimeMs })), before);
  assert.strictEqual(before[0].sha256, EXPECTED.motionVideo);
  assert.strictEqual(before[1].sha256, EXPECTED.motionClip);
  assert.strictEqual(first.approvalState, APPROVAL_STATE);
  assert.strictEqual(first.candidate.id, "AL");
  assert.strictEqual(first.candidate.scaleRelativeToRejectedProofPercent, 60);
  assert.strictEqual(first.candidate.rotationDegrees, -15);
  assert.deepStrictEqual(first.candidate.translation, { x: 0, y: 0 });
  assert.deepStrictEqual(first.candidate.brushHandleAnchor, { x: 302, y: 314 });
  assert.deepStrictEqual(first.candidate.handGripAnchor, { x: 302, y: 314 });
  assert.strictEqual(first.candidate.metrics.handFrontOcclusionPixels, 279);
  assert.strictEqual(first.integrity.previousMotionVideo.state, "REJECTED_BY_HUMAN_VISUAL_REVIEW");
  assert.strictEqual(first.execution.motionGenerated, false);
  assert.strictEqual(first.execution.providerCalls, 0);
  assert.strictEqual(first.execution.productionIntegrationChanged, false);
  assert.strictEqual(first.humanVisualReviewRequired, true);
  assert.deepStrictEqual((await sharp(absolute(PATHS.fullBody)).metadata()).width, 1024);
  assert.deepStrictEqual((await sharp(absolute(PATHS.closeup)).metadata()).width, 1300);
  assert.strictEqual(second.reportSha256, first.reportSha256);
  return first;
}

module.exports = { runCandidateAlPreviewTests };
if (require.main === module) runCandidateAlPreviewTests().then(() => console.log("Candidate AL static grip preview tests PASS")).catch((error) => { console.error(error.stack || error); process.exit(1); });
