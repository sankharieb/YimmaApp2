"use strict";

const crypto = require("crypto");
const { stableStringify } = require("./productionSceneReferenceResolver");

const QUALITY_DIMENSIONS = Object.freeze([
  "technicalIntegrity", "identityFidelity", "yimmaIdentityFidelity", "learnerIdentityFidelity", "teachingActionClarity",
  "requiredContactClarity", "requiredObjectClarity", "sceneIntegration", "sensorySimplicity",
  "compositionQuality", "environmentSupport", "continuityFidelity",
]);
const QUALITY_STATUSES = Object.freeze(["PASS", "FAIL", "NOT_EVALUATED", "REVIEW_REQUIRED"]);
const HUMAN_REVIEW_REASONS = Object.freeze([
  "MASCOT_IDENTITY_DRIFT", "LEARNER_IDENTITY_DRIFT", "TEACHING_ACTION_UNCLEAR",
  "TEACHING_ACTION_NOT_DOMINANT", "TEACHING_ACTION_INSUFFICIENTLY_PROMINENT", "REQUIRED_CONTACT_UNCLEAR", "REQUIRED_OBJECT_UNCLEAR",
  "SENSORY_CLUTTER", "ENVIRONMENT_DOMINATES", "SCENE_INTEGRATION_FAILURE", "QUALITY_BELOW_TARGET",
]);

function dimension(status = "NOT_EVALUATED", confidence = null) {
  if (!QUALITY_STATUSES.includes(status)) throw new Error(`Unsupported quality status: ${status}`);
  if (confidence !== null && (typeof confidence !== "number" || confidence < 0 || confidence > 1)) throw new Error("Quality confidence must be null or between 0 and 1.");
  return { status, confidence };
}

function createHumanProductionReview(input) {
  const body = {
    contractName: "ProductionSceneHumanReview",
    schemaVersion: "1.0.0",
    sceneRenderResultId: input.sceneRenderResultId,
    decision: input.decision,
    reasons: [...input.reasons],
    dimensionAssessments: { ...input.dimensionAssessments },
    publicationEligible: input.decision === "APPROVE",
    reviewedAt: input.reviewedAt,
    reviewerAuthority: "HUMAN_PRODUCTION_REVIEW",
  };
  const digest = crypto.createHash("sha256").update(stableStringify(body)).digest("hex");
  return { ...body, humanReviewId: `production_scene_human_review_${digest.slice(0, 20)}` };
}

function buildFirstBrushHairScene3HumanReview(sceneRenderResultId, reviewedAt = new Date().toISOString()) {
  return createHumanProductionReview({
    sceneRenderResultId,
    decision: "REGENERATE",
    reasons: ["MASCOT_IDENTITY_DRIFT", "TEACHING_ACTION_NOT_DOMINANT", "SENSORY_CLUTTER"],
    reviewedAt,
    dimensionAssessments: {
      identityFidelity: dimension("FAIL"),
      yimmaIdentityFidelity: dimension("FAIL"),
      teachingActionClarity: dimension("FAIL"),
      sensorySimplicity: dimension("FAIL"),
    },
  });
}

function evaluateProductionSceneQuality({ technicalInspection, humanReview = null }) {
  const dimensions = Object.fromEntries(QUALITY_DIMENSIONS.map((name) => [name, dimension()]));
  dimensions.technicalIntegrity = dimension(technicalInspection?.passed === true ? "PASS" : "FAIL");
  if (humanReview) Object.entries(humanReview.dimensionAssessments || {}).forEach(([name, value]) => { if (dimensions[name]) dimensions[name] = value; });
  const state = technicalInspection?.passed !== true
    ? "FAILED_TECHNICAL_INSPECTION"
    : !humanReview ? "REQUIRES_HUMAN_REVIEW"
      : humanReview.decision === "APPROVE" ? "PASSED" : "FAILED_HUMAN_REVIEW";
  return {
    contractName: "ProductionSceneQualityEvaluation",
    schemaVersion: "1.0.0",
    state,
    dimensions,
    humanReviewDecision: humanReview?.decision || null,
    humanReviewReasons: humanReview ? [...humanReview.reasons] : [],
    publicationEligible: state === "PASSED" && humanReview?.publicationEligible === true,
  };
}

module.exports = { QUALITY_DIMENSIONS, QUALITY_STATUSES, HUMAN_REVIEW_REASONS, dimension, createHumanProductionReview, buildFirstBrushHairScene3HumanReview, evaluateProductionSceneQuality };
