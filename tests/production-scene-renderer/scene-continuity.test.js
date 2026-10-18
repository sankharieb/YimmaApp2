"use strict";

const { validateSceneContinuityState } = require("../../lib/production-scene-renderer");
const { clone, buildContinuityState } = require("./fixtures");
const { assertValid, assertInvalid } = require("./testAssertions");

function runSceneContinuityTests() {
  assertValid(validateSceneContinuityState(buildContinuityState(1)), "valid Scene 1 continuity");
  assertValid(validateSceneContinuityState(buildContinuityState(2)), "valid Scene 2 continuation");

  const rejected = buildContinuityState(2);
  rejected.previousScene.sceneRenderStatus = "REJECTED_BY_QUALITY_GATE";
  assertInvalid(validateSceneContinuityState(rejected), "REJECTED_FRAME_CONTINUITY_EVIDENCE", "rejected previous frame evidence");

  const collision = buildContinuityState(1);
  collision.objects.push({ ...clone(collision.objects[0]), assetId: "different_hairbrush_asset" });
  assertInvalid(validateSceneContinuityState(collision), "OBJECT_CONTINUITY_COLLISION", "object continuity collision");

  const orientationFlip = buildContinuityState(2);
  orientationFlip.environment.spatialOrientation = "mirror_left_sink_center";
  orientationFlip.visualLanguage.spatialOrientation = "mirror_left_sink_center";
  assertInvalid(validateSceneContinuityState(orientationFlip), "ENVIRONMENT_ORIENTATION_FLIP", "orientation flip without permission");
}

module.exports = { runSceneContinuityTests };
