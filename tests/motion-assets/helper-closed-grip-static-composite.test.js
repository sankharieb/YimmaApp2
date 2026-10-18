"use strict";

const assert = require("assert");
const crypto = require("crypto");
const fs = require("fs");
const path = require("path");
const sharp = require("sharp");
const { PATHS, EXPECTED, SOURCE_WRIST, TARGET_WRIST, DRAW_ORDER, buildHelperClosedGripStaticComposite } = require("../../scripts/build-helper-closed-grip-static-composite");

const ROOT = path.resolve(__dirname, "../..");
const absolute = (value) => path.join(ROOT, value);
const sha256 = (value) => crypto.createHash("sha256").update(value).digest("hex");

async function runHelperClosedGripStaticCompositeTests() {
  const protectedKeys = ["source", "body", "upperArm", "forearm", "brush", "previousMotion"];
  const before = Object.fromEntries(protectedKeys.map((key) => [key, sha256(fs.readFileSync(absolute(PATHS[key])))]));
  assert.deepStrictEqual(before, Object.fromEntries(protectedKeys.map((key) => [key, EXPECTED[key]])));
  const first = await buildHelperClosedGripStaticComposite();
  const outputs = [PATHS.handBack, PATHS.handFront, PATHS.fullBody, PATHS.closeup, PATHS.comparison, PATHS.occlusion, PATHS.candidate, PATHS.report];
  const outputHashes = outputs.map((item) => sha256(fs.readFileSync(absolute(item))));
  const second = await buildHelperClosedGripStaticComposite();
  assert.deepStrictEqual(outputs.map((item) => sha256(fs.readFileSync(absolute(item)))), outputHashes, "outputs must be deterministic");
  assert.deepStrictEqual(Object.fromEntries(protectedKeys.map((key) => [key, sha256(fs.readFileSync(absolute(PATHS[key])))])), before);
  assert.strictEqual(first.extraction.bakedBrushContaminationPixels, 0);
  assert.strictEqual(first.integrity.sourceColorsOnly, true);
  assert.strictEqual(first.integrity.layerOverlapPixels, 0);
  assert.deepStrictEqual(first.drawOrder, DRAW_ORDER);
  assert.strictEqual(first.drawOrder.indexOf("object_hair_brush_v2"), first.drawOrder.indexOf("closed_grip_hand_back") + 1);
  assert.strictEqual(first.drawOrder.indexOf("closed_grip_hand_front"), first.drawOrder.indexOf("object_hair_brush_v2") + 1);
  assert.deepStrictEqual(first.handTransform.sourceWrist, SOURCE_WRIST);
  assert.deepStrictEqual(first.handTransform.targetWrist, TARGET_WRIST);
  assert.strictEqual(first.result, "EXTRACTION_REQUIRES_HUMAN_ART_EDIT");
  assert.strictEqual(first.wristAlignment.geometricOverlapCompatible, true);
  assert.strictEqual(first.wristAlignment.finalVisibleContinuityCompatible, false);
  assert.ok(first.wristAlignment.forearmOverlapPixels >= 20);
  assert.strictEqual(first.gripRelationship.staticReadabilityPassed, false);
  assert.strictEqual(first.approval.state, "CANDIDATE_FAILED_STATIC_RECOMPOSITION");
  for (const field of ["humanApproved", "approvedForMotion", "productionEligible", "preferred", "editoriallyApproved"]) assert.strictEqual(first.approval[field], false);
  assert.strictEqual(first.integrity.providerCalls, 0);
  assert.strictEqual(first.integrity.openAiCalls, 0);
  assert.strictEqual(first.integrity.productionRuntimeChanged, false);
  assert.strictEqual(first.integrity.videoGeneration, false);
  assert.strictEqual(first.replacementBrush.sha256, EXPECTED.brush);
  assert.strictEqual((await sharp(absolute(PATHS.handBack)).metadata()).width, 1024);
  assert.strictEqual((await sharp(absolute(PATHS.handFront)).metadata()).height, 1536);
  assert.strictEqual(second.reportSha256, first.reportSha256);
  return first;
}

module.exports = { runHelperClosedGripStaticCompositeTests };
if (require.main === module) runHelperClosedGripStaticCompositeTests().then(() => console.log("Helper closed-grip static composite tests PASS")).catch((error) => { console.error(error.stack || error); process.exit(1); });
