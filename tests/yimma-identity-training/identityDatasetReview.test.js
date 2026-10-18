"use strict";
const assert = require("assert");
const review = require("../../lib/yimma-identity-training/identityDatasetReview");
function gates(status = "PASS") { return Object.fromEntries(review.REQUIRED_GATES.map((gate) => [gate, { status }])); }
function record(overrides = {}) { return { assetId: "fixture", criteria: gates(), autoFailReasons: [], finalDecision: "APPROVED", trainingEligible: true, normalizedLabels: { viewAngle: "FRONT", expression: "WELCOMING_NEUTRAL", pose: "IDLE_STANDING" }, ...overrides }; }
function run() {
  assert.equal(review.classifyViewAngle("side_left"), "SIDE"); assert.equal(review.classifyViewAngle("three_quarter_right"), "THREE_QUARTER"); assert.equal(review.classifyExpression("calm"), "PATIENT_CALM"); assert.equal(review.classifyPose("demonstrating"), "ACTIVE_DEMONSTRATING");
  assert.equal(review.approveIfAllMandatoryPass(record()), true);
  const requiredMeasurement = { skinColorRgb: [247, 180, 196], eyeColorRgb: [155, 114, 207], gillColorRgb: [200, 168, 232], freckleColorRgb: [232, 149, 173], leftGillCount: 3, rightGillCount: 3, freckleCount: 7, headToBodyWidthRatio: 0.82, cheekBlushPresent: true, cheekBlushSymmetric: true, mouthExpressionAllowed: true, emotionallySafe: true, hasAlpha: true, backgroundIsolatable: false, width: 512, height: 512 };
  assert.equal(Object.values(review.evaluateMeasuredCriteria(requiredMeasurement)).every(Boolean), true);
  assert.equal(review.evaluateMeasuredCriteria({ ...requiredMeasurement, leftGillCount: 2 }).gillCount, false);
  assert.equal(review.evaluateMeasuredCriteria({ ...requiredMeasurement, freckleCount: 10 }).frecklesCount, false);
  assert.equal(review.evaluateMeasuredCriteria({ ...requiredMeasurement, headToBodyWidthRatio: 0.85 }).proportions, false);
  assert.equal(review.evaluateMeasuredCriteria({ ...requiredMeasurement, skinColorRgb: [247, 180, 212] }).skinColor, false);
  assert.equal(review.evaluateMeasuredCriteria({ ...requiredMeasurement, width: 511 }).resolution, false);
  assert.equal(review.approveIfAllMandatoryPass(record({ criteria: { ...gates(), gillCount: { status: "FAIL" } } })), false);
  assert.throws(() => review.validateReviewDecision(record({ finalDecision: "APPROVED", trainingEligible: true, criteria: { ...gates(), resolution: { status: "FAIL" } } })), /INVALID_DATASET_REVIEW_DECISION/);
  assert.throws(() => review.validateReviewDecision(record({ finalDecision: "REJECTED", trainingEligible: true })), /INVALID_DATASET_REVIEW_DECISION/);
  const approved = Array.from({ length: 15 }, (_, index) => record({ assetId: `approved_${index}`, normalizedLabels: { viewAngle: index < 3 ? "FRONT" : index < 5 ? "THREE_QUARTER" : "SIDE", expression: index < 3 ? "WELCOMING_NEUTRAL" : index < 5 ? "ENCOURAGING" : index < 7 ? "CELEBRATING" : "PATIENT_CALM", pose: index < 3 ? "IDLE_STANDING" : "ACTIVE_DEMONSTRATING" } }));
  const summary = review.summarizeReviews(approved); assert.equal(summary.countGate, "PASS"); assert.equal(summary.coverageStatus, "PASS");
  const rejected = record({ finalDecision: "REJECTED", trainingEligible: false, autoFailReasons: ["UNVERIFIABLE_REQUIRED_TRAIT"] });
  assert.equal(review.summarizeReviews([...approved, rejected]).effectiveImageCount, 15);
  console.log("Yimma identity dataset review tests PASS");
}
if (require.main === module) run(); module.exports = { run };
