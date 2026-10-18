"use strict";

const assert = require("assert");
const crypto = require("crypto");
const fs = require("fs");
const path = require("path");
const sharp = require("sharp");
const { PATHS, EXPECTED, SCALE_PERCENTAGES, ROTATIONS, buildHelperBrushGripCalibration } = require("../../scripts/build-helper-brush-grip-calibration");

const ROOT = path.resolve(__dirname, "../..");
const absolute = (value) => path.join(ROOT, value);
const sha256 = (value) => crypto.createHash("sha256").update(value).digest("hex");

async function runHelperBrushGripCalibrationTests() {
  const protectedPaths = [PATHS.motionVideo, PATHS.motionClip];
  const before = protectedPaths.map((item) => ({ sha256: sha256(fs.readFileSync(absolute(item))), mtimeMs: fs.statSync(absolute(item)).mtimeMs }));
  const report = await buildHelperBrushGripCalibration();
  const after = protectedPaths.map((item) => ({ sha256: sha256(fs.readFileSync(absolute(item))), mtimeMs: fs.statSync(absolute(item)).mtimeMs }));
  assert.deepStrictEqual(after, before, "Static calibration must not regenerate or touch motion artifacts");
  assert.strictEqual(after[0].sha256, EXPECTED.motionVideo);
  assert.strictEqual(after[1].sha256, EXPECTED.motionClip);
  assert.strictEqual(report.scope, "STATIC_CALIBRATION_ONLY");
  assert.strictEqual(report.rejectedMotionReview.state, "REJECTED_BY_HUMAN_VISUAL_REVIEW");
  assert.strictEqual(report.decompositionApproval.state, "APPROVED_FOR_MOTION");
  assert.strictEqual(report.decompositionApproval.preserved, true);
  assert.strictEqual(report.candidateCount, SCALE_PERCENTAGES.length * ROTATIONS.length);
  for (const scale of SCALE_PERCENTAGES) for (const rotation of ROTATIONS) {
    assert(report.candidates.some((candidate) => candidate.scaleRelativeToRejectedProofPercent === scale && candidate.rotationDegrees === rotation));
  }
  assert(report.candidates.some((candidate) => candidate.metrics.handFrontOcclusionPixels > 0));
  assert(report.candidates.every((candidate) => candidate.metrics.handlePixelsInsideGripCavity > 0));
  assert.strictEqual(report.programmaticRecommendation.candidateId, "AN");
  assert.strictEqual(report.programmaticRecommendation.automaticallyApproved, false);
  assert.strictEqual(report.constraints.motionRegenerated, false);
  assert.strictEqual(report.constraints.providerCalls, 0);
  assert.strictEqual(report.humanReviewRequired, true);
  assert.deepStrictEqual((await sharp(absolute(PATHS.sheet)).metadata()).width, 1960);
  assert.deepStrictEqual((await sharp(absolute(PATHS.closeupSheet)).metadata()).width, 2100);
  return report;
}

module.exports = { runHelperBrushGripCalibrationTests };
if (require.main === module) runHelperBrushGripCalibrationTests().then(() => console.log("Helper brush-grip static calibration tests PASS")).catch((error) => { console.error(error.stack || error); process.exit(1); });
