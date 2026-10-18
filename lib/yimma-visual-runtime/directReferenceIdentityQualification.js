"use strict";

const { MAD_THRESHOLD, MEMORY_RESERVE_BYTES } = require("./structuralPoseABProof");

const REFERENCE_AUTHORITY_TYPES = Object.freeze({ IDENTITY_GUIDANCE: "reference shapes generated identity semantically", INITIALIZATION_IMAGE: "reference provides pixel starting state (img2img)", SPATIAL_TEMPLATE: "reference provides spatial/structural layout", PIXEL_STARTING_STATE: "reference is merely a noisy initialization" });
const PROTECTED_TRAITS = Object.freeze(["faceShape", "hairStyle", "hairColor", "roundGlasses", "clothingColorDirection", "facialProportions", "overallIdentityRecognizable"]);

function validateAuthority(authority) {
  if (authority !== "IDENTITY_GUIDANCE") throw new Error("REFERENCE_MECHANISM_NOT_IDENTITY_CONDITIONING");
  return true;
}
function evaluateGate1({ baselineValid, conditionedValid, mad, baselineHash, conditionedHash }) {
  const passed = Boolean(baselineValid && conditionedValid && baselineHash !== conditionedHash && mad >= MAD_THRESHOLD);
  return { gate1Passed: passed, pixelMAD: mad, conditionedDiffersFromBaseline: baselineHash !== conditionedHash };
}
function createHumanReview() { return { reviewStatus: "PENDING_HUMAN_REVIEW", traitReview: Object.fromEntries(PROTECTED_TRAITS.map((trait) => [trait, "UNCLEAR"])), unwantedIdentityDrift: "UNCLEAR", gate2: "PENDING_HUMAN_REVIEW" }; }
function evaluateHumanReview(review) {
  const values = Object.values(review.traitReview || {}); const passCount = values.filter((value) => value === "PASS").length; const unclearCount = values.filter((value) => value === "UNCLEAR").length;
  return { passCount, unclearCount, passed: passCount >= 5 && review.traitReview?.overallIdentityRecognizable === "PASS" && review.unwantedIdentityDrift !== "MAJOR" && unclearCount <= 1 };
}
module.exports = { REFERENCE_AUTHORITY_TYPES, PROTECTED_TRAITS, validateAuthority, evaluateGate1, createHumanReview, evaluateHumanReview, MAD_THRESHOLD, MEMORY_RESERVE_BYTES };
