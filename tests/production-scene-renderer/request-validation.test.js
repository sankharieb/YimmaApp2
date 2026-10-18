"use strict";

const {
  validateProductionSceneRenderRequest,
} = require("../../lib/production-scene-renderer");
const { clone, buildRequest } = require("./fixtures");
const { assertValid, assertInvalid } = require("./testAssertions");

function runRequestValidationTests() {
  assertValid(validateProductionSceneRenderRequest(buildRequest("DRAFT")), "valid DRAFT request");
  assertValid(validateProductionSceneRenderRequest(buildRequest("RESOLVED")), "valid RESOLVED request");

  const contaminated = buildRequest("RESOLVED");
  contaminated.scene.providerId = "forbidden_provider";
  assertInvalid(validateProductionSceneRenderRequest(contaminated), "PROVIDER_CONTAMINATION", "provider contamination");

  const absolutePath = buildRequest("RESOLVED");
  absolutePath.yimma.poseReference.repositoryRelativePath = "C:\\private\\pose.png";
  assertInvalid(validateProductionSceneRenderRequest(absolutePath), "ASSET_PATH_NOT_REPOSITORY_RELATIVE", "absolute reference path");

  const invalidEnum = buildRequest("RESOLVED");
  invalidEnum.scene.cameraFraming = "BIRDSEYE";
  assertInvalid(validateProductionSceneRenderRequest(invalidEnum), "INVALID_ENUM", "invalid camera enum");

  const invalidRectangle = buildRequest("RESOLVED");
  invalidRectangle.renderHints.visualFocusRegion = { x: 0.8, y: 0.2, width: 0.4, height: 0.5 };
  assertInvalid(validateProductionSceneRenderRequest(invalidRectangle), "RECTANGLE_OUT_OF_BOUNDS", "invalid normalized rectangle");

  const missingRequiredReference = buildRequest("RESOLVED");
  missingRequiredReference.objects[0].reference = null;
  assertInvalid(validateProductionSceneRenderRequest(missingRequiredReference), "RESOLVED_REFERENCE_REQUIRED", "resolved missing object reference");

  const unlockedIdentity = buildRequest("RESOLVED");
  unlockedIdentity.yimma.identityLockRequired = false;
  assertInvalid(validateProductionSceneRenderRequest(unlockedIdentity), "IDENTITY_LOCK_REQUIRED", "identity lock false");

  const noHumanReview = buildRequest("RESOLVED");
  noHumanReview.quality.humanReviewRequired = false;
  assertInvalid(validateProductionSceneRenderRequest(noHumanReview), "INVALID_PRODUCTION_QUALITY_REQUIREMENT", "human review false");

  const nonProductionResolvedObject = buildRequest("RESOLVED");
  nonProductionResolvedObject.objects[0].reference.productionEligible = false;
  assertInvalid(validateProductionSceneRenderRequest(nonProductionResolvedObject), "REFERENCE_NOT_PRODUCTION_ELIGIBLE", "resolved non-production reference");

  const proseContainsPrompt = clone(buildRequest("RESOLVED"));
  proseContainsPrompt.educationalIntent.scenePurpose = "Prompt the learner gently without showing text.";
  assertValid(validateProductionSceneRenderRequest(proseContainsPrompt), "legitimate prose containing prompt");
}

module.exports = { runRequestValidationTests };
