"use strict";

const assert = require("assert");
const crypto = require("crypto");
const fs = require("fs");
const path = require("path");
const { validateMotionActionClip } = require("../../lib/motion-assets");
const { PATHS, GEOMETRY, frameGeometry, buildHelperBrushStrokeMotionProof } = require("../../scripts/build-helper-brush-stroke-motion-proof");

const ROOT = path.resolve(__dirname, "../..");
const absolute = (value) => path.join(ROOT, value);
const sha256 = (value) => crypto.createHash("sha256").update(value).digest("hex");

async function runHelperBrushStrokeMotionProofTests() {
  const first = await buildHelperBrushStrokeMotionProof();
  const deterministicPaths = [PATHS.video, PATHS.start, PATHS.mid, PATHS.end, PATHS.clip, PATHS.report];
  const firstHashes = deterministicPaths.map((item) => sha256(fs.readFileSync(absolute(item))));
  const second = await buildHelperBrushStrokeMotionProof();
  assert.deepStrictEqual(deterministicPaths.map((item) => sha256(fs.readFileSync(absolute(item)))), firstHashes);
  assert.strictEqual(first.preview.durationMs, 4600); assert.strictEqual(first.preview.fps, 15); assert.strictEqual(first.preview.frameCount, 69);
  assert.strictEqual(first.acceptance.upperArmStationaryEveryFrame, true); assert.strictEqual(first.acceptance.openingConcealedByStaticLayerStack, true);
  assert.strictEqual(first.acceptance.forearmConnectedAtElbowEveryFrame, true); assert.strictEqual(first.acceptance.handRigidlyAttachedToForearmEveryFrame, true); assert.strictEqual(first.acceptance.brushHandleLockedToGripEveryFrame, true);
  assert.strictEqual(first.acceptance.bristlesStayOnViewerLeftHairPath, true); assert.strictEqual(first.acceptance.brushCrossesFace, false);
  assert.strictEqual(first.execution.providerCalls, 0); assert.strictEqual(first.execution.productionIntegrationChanges, false);
  assert.deepStrictEqual(frameGeometry(0).target, GEOMETRY.contactStart); assert.deepStrictEqual(frameGeometry(GEOMETRY.frameCount - 1).target, GEOMETRY.contactEnd);
  assert(frameGeometry(34).progress > 0 && frameGeometry(34).progress < 1);
  const clip = JSON.parse(fs.readFileSync(absolute(PATHS.clip), "utf8")); assert.strictEqual(validateMotionActionClip(clip).valid, true);
  assert(clip.keyframes.every((frame) => frame.layerStates.find((item) => item.layerId === "right_upper_arm_static")?.stationary === true));
  return { first, second };
}

module.exports = { runHelperBrushStrokeMotionProofTests };
if (require.main === module) runHelperBrushStrokeMotionProofTests().then(() => console.log("Helper brush-stroke motion proof tests PASS")).catch((error) => { console.error(error.stack || error); process.exit(1); });
