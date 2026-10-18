"use strict";

const { runMotionAssetTests } = require("../tests/motion-assets/motion-assets.test");
const { runHelperArmOptionATests } = require("../tests/motion-assets/helper-arm-option-a.test");
const { runHelperBrushStrokeMotionProofTests } = require("../tests/motion-assets/helper-brush-stroke-motion-proof.test");
const { runHelperClosedGripStaticCompositeTests } = require("../tests/motion-assets/helper-closed-grip-static-composite.test");
const { runHelperClosedGripForearmStaticValidationTests } = require("../tests/motion-assets/helper-closed-grip-forearm-static-validation.test");
const { runHelperClosedGripRigidArmMotionProofTests } = require("../tests/motion-assets/helper-closed-grip-rigid-arm-motion-proof.test");
const { runHelperBristleHairContactCalibrationTests } = require("../tests/motion-assets/helper-bristle-hair-contact-calibration.test");
const { runHelperThreePoseBrushingKinematicsTests } = require("../tests/motion-assets/helper-three-pose-brushing-kinematics.test");
const { runHelperShortHairContourStrokeTests } = require("../tests/motion-assets/helper-short-hair-contour-stroke.test");

async function main() {
  runMotionAssetTests();
  await runHelperArmOptionATests();
  await runHelperBrushStrokeMotionProofTests();
  await runHelperClosedGripStaticCompositeTests();
  await runHelperClosedGripForearmStaticValidationTests();
  await runHelperClosedGripRigidArmMotionProofTests();
  await runHelperBristleHairContactCalibrationTests();
  await runHelperThreePoseBrushingKinematicsTests();
  await runHelperShortHairContourStrokeTests();
  console.log("Motion asset / rig contract tests PASS");
}

main().catch((error) => { console.error("Motion asset / rig contract tests FAIL"); console.error(error instanceof Error ? error.stack || error.message : error); process.exit(1); });
