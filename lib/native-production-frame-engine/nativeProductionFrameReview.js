"use strict";

const { stableHash } = require("./nativeFrameCompositionPreflight");

const REVIEW_DECISIONS = Object.freeze(["APPROVED", "REJECTED"]);
const REVIEW_REASONS = Object.freeze([
  "DUPLICATE_REQUIRED_OBJECT",
  "REQUIRED_CONTACT_UNCLEAR",
  "TEACHING_ACTION_UNCLEAR",
  "SCENE_INTEGRATION_FAILURE",
]);

function createNativeProductionFrameHumanReview(input) {
  if (!REVIEW_DECISIONS.includes(input.decision)) throw new Error("NATIVE_FRAME_REVIEW_DECISION_INVALID");
  if (!Array.isArray(input.reasons) || input.reasons.some((reason) => !REVIEW_REASONS.includes(reason))) throw new Error("NATIVE_FRAME_REVIEW_REASON_INVALID");
  const body = {
    contractName: "NativeProductionFrameHumanReview",
    schemaVersion: "1.0.0",
    candidateExecutionId: input.candidateExecutionId,
    candidatePath: input.candidatePath,
    candidateSha256: input.candidateSha256,
    decision: input.decision,
    reasons: [...input.reasons],
    dimensionAssessments: { ...input.dimensionAssessments },
    identitySourcePreservation: input.identitySourcePreservation,
    publicationEligible: input.decision === "APPROVED",
    reviewerAuthority: "MICHEL",
    reviewSource: "SPRINT_6_2A_USER_DIRECTIVE",
    reviewRecordedDate: input.reviewRecordedDate,
  };
  return { ...body, reviewId: `native_production_frame_review_${stableHash(body).slice(0, 20)}` };
}

module.exports = { REVIEW_DECISIONS, REVIEW_REASONS, createNativeProductionFrameHumanReview };
