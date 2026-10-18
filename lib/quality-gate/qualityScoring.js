"use strict";

const { QUALITY_STATUS } = require("./qualityTypes");

function clamp01(value) {
  return Math.max(0, Math.min(1, value));
}

function scoreQualityAssessment(ruleResult) {
  const { context, qualityStatus, flags } = ruleResult;

  let identityConfidence = 0.5;
  let educationalConfidence = 0.5;
  let sceneCompleteness = 0.5;
  let providerConfidence = 0.5;

  if (context.providerQualityTier === "prototype") {
    providerConfidence = 0.35;
  } else if (context.providerQualityTier === "production") {
    providerConfidence = 0.95;
  } else if (context.providerQualityTier === "cinematic") {
    providerConfidence = 0.98;
  } else if (context.providerQualityTier === "hero") {
    providerConfidence = 1;
  }

  if (context.mascotReferencePresent) {
    identityConfidence = 0.8;
  } else if (qualityStatus === QUALITY_STATUS.PROTOTYPE) {
    identityConfidence = 0.2;
  } else {
    identityConfidence = 0.1;
  }

  if (context.kind === "scene_image") {
    educationalConfidence = 0.81;
    sceneCompleteness = 0.9;
  } else if (context.kind === "environment_image") {
    educationalConfidence = 0.35;
    sceneCompleteness = 0.6;
  } else {
    educationalConfidence = 0.2;
    sceneCompleteness = 0.25;
  }

  if (flags.includes("mascot_reference_missing")) {
    identityConfidence = 0;
  }
  if (flags.includes("identity_validation_failed")) {
    identityConfidence = Math.min(identityConfidence, 0.1);
  }
  if (flags.includes("not_a_scene_image")) {
    educationalConfidence = Math.min(educationalConfidence, 0.3);
  }

  return {
    identityConfidence: clamp01(identityConfidence),
    educationalConfidence: clamp01(educationalConfidence),
    sceneCompleteness: clamp01(sceneCompleteness),
    providerConfidence: clamp01(providerConfidence),
  };
}

module.exports = {
  scoreQualityAssessment,
};

