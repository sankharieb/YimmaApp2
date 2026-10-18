"use strict";

const assert = require("assert");
const crypto = require("crypto");
const fs = require("fs");
const path = require("path");
const sharp = require("sharp");
const { REJECTION_STATE, OFFSETS, PATHS, EXPECTED, buildTargetedBrushGripTranslationSheet } = require("../../scripts/build-helper-brush-grip-targeted-translation");
const ROOT = path.resolve(__dirname, "../.."); const absolute = (value) => path.join(ROOT, value); const sha256 = (value) => crypto.createHash("sha256").update(value).digest("hex");

async function runTargetedTranslationTests() {
  const protectedPaths = [PATHS.motionVideo, PATHS.motionClip]; const before = protectedPaths.map((item) => ({ sha256: sha256(fs.readFileSync(absolute(item))), mtimeMs: fs.statSync(absolute(item)).mtimeMs }));
  const first = await buildTargetedBrushGripTranslationSheet(); const firstHashes = [PATHS.sheet, PATHS.report, PATHS.rejection, PATHS.priorApproval, PATHS.priorPreviewReport].map((item) => sha256(fs.readFileSync(absolute(item)))); const second = await buildTargetedBrushGripTranslationSheet();
  assert.deepStrictEqual([PATHS.sheet, PATHS.report, PATHS.rejection, PATHS.priorApproval, PATHS.priorPreviewReport].map((item) => sha256(fs.readFileSync(absolute(item)))), firstHashes);
  assert.deepStrictEqual(protectedPaths.map((item) => ({ sha256: sha256(fs.readFileSync(absolute(item))), mtimeMs: fs.statSync(absolute(item)).mtimeMs })), before);
  assert.strictEqual(before[0].sha256, EXPECTED.motionVideo); assert.strictEqual(before[1].sha256, EXPECTED.motionClip);
  assert.strictEqual(first.sourceCandidate.rejectionState, REJECTION_STATE); assert.strictEqual(first.frozenGeometry.scalePercent, 60); assert.strictEqual(first.frozenGeometry.rotationDegrees, -15); assert.strictEqual(first.candidateCount, 9);
  assert.deepStrictEqual(first.offsets, OFFSETS); assert(first.candidates.every((item) => item.intrinsicScale === 0.13902829 && item.rotationDegrees === -15)); assert(first.candidates.every((item) => item.geometryChecks.handleCenterline.crossesVisibleHandOpening)); assert(first.candidates.every((item) => item.geometryChecks.handFrontOcclusion.present));
  assert.strictEqual(first.programmaticRecommendation.automaticallyApproved, false); assert.strictEqual(first.approval.selectedCandidateId, null); assert.strictEqual(first.approval.previousMotionRemainsRejected, true); assert.strictEqual(first.execution.motionGenerated, false); assert.strictEqual(first.execution.providerCalls, 0); assert.strictEqual(first.humanReviewRequired, true);
  const sheet = await sharp(absolute(PATHS.sheet)).metadata(); assert.strictEqual(sheet.width, 1782); assert.strictEqual(sheet.height, 2280); assert.strictEqual(second.reportSha256, first.reportSha256);
  return first;
}
module.exports = { runTargetedTranslationTests };
if (require.main === module) runTargetedTranslationTests().then(() => console.log("Targeted brush-grip translation tests PASS")).catch((error) => { console.error(error.stack || error); process.exit(1); });
