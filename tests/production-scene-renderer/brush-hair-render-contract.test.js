"use strict";

const assert = require("assert");
const {
  validateProductionSceneRenderRequest,
  validateTeachingAction,
} = require("../../lib/production-scene-renderer");
const {
  buildRequest,
  buildBrushHairScene3TeachingAction,
  buildBrushHairScene4TeachingAction,
} = require("./fixtures");
const { assertValid } = require("./testAssertions");

function runBrushHairRenderContractTests() {
  const request = buildRequest("RESOLVED");
  assertValid(validateProductionSceneRenderRequest(request), "resolved Brush Hair render request");
  assert.strictEqual(request.objects.filter((object) => object.semanticName === "hairbrush").length, 1);
  assert.strictEqual(request.objects[0].continuityId, "hairbrush_continuity_v1");
  assert.strictEqual(request.learner.representationStyle, "GENERIC_STYLIZED_CHILD");
  assert.strictEqual(request.quality.humanReviewRequired, true);
  assertValid(validateTeachingAction(buildBrushHairScene3TeachingAction()), "Brush Hair Scene 3 fixture");
  assertValid(validateTeachingAction(buildBrushHairScene4TeachingAction()), "Brush Hair Scene 4 fixture");
}

module.exports = { runBrushHairRenderContractTests };
