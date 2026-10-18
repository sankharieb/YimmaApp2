"use strict";

const REQUIRED_FRAME_APPROVALS = Object.freeze([
  "technicalInspection", "humanVisualReview", "yimmaIdentity", "learnerIdentity",
  "teachingAction", "requiredContact", "sceneIntegration",
]);

function evaluateApprovedProductionFrame(candidate) {
  const checks = Object.fromEntries(REQUIRED_FRAME_APPROVALS.map((name) => [name, candidate?.approvals?.[name] === "PASS"]));
  const blockers = Object.entries(checks).filter(([, passed]) => !passed).map(([name]) => name);
  return {
    contractName: "ApprovedProductionFrame",
    schemaVersion: "1.0.0",
    frameArtifactId: candidate?.frameArtifactId || null,
    approvalState: blockers.length === 0 ? "APPROVED" : "BLOCKED",
    checks,
    blockers,
    animationSourceEligible: blockers.length === 0,
    publicationEligible: false,
  };
}

module.exports = { REQUIRED_FRAME_APPROVALS, evaluateApprovedProductionFrame };
