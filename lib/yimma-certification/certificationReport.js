"use strict";

const { CERTIFICATION_STATUSES, CERTIFICATION_VERSION } = require("./types");
const { summarizeStatuses } = require("./certificationValidation");

function buildCertificationReport(input) {
  const startedAt = input.startedAt || new Date().toISOString();
  const completedAt = input.completedAt || new Date().toISOString();
  const overallStatus = input.status || summarizeStatuses(input.checks || []);

  const warnings = [];
  const errors = [];
  for (const check of input.checks || []) {
    if (check.status === CERTIFICATION_STATUSES.WARN) {
      warnings.push(`${check.name}: ${check.error || "warning"}`);
    }
    if (check.status === CERTIFICATION_STATUSES.FAIL) {
      errors.push(`${check.name}: ${check.error || "failed"}`);
    }
  }

  const recommendations = [];
  if (warnings.length > 0) {
    recommendations.push("Review warning checks before treating this certification run as production-ready.");
  }
  if (errors.length > 0) {
    recommendations.push("Resolve failed checks and rerun certification.");
  }

  return {
    certificationVersion: CERTIFICATION_VERSION,
    certificationRunId: input.certificationRunId,
    startedAt,
    completedAt,
    status: overallStatus,
    scenario: input.scenario,
    checks: input.checks || [],
    missionId: input.missionId || null,
    pipelineRunId: input.pipelineRunId || null,
    artifactCount: input.artifactCount || 0,
    timelineEventCount: input.timelineEventCount || 0,
    executionMode: input.executionMode || null,
    qualityAssessment: input.qualityAssessment || null,
    humanReviewStatus: input.humanReviewStatus || null,
    publicationStatus:
      input.publicationStatus ||
      input.humanReviewStatus?.publicationStatus ||
      "NOT_REVIEWED",
    officialAssetEligible:
      typeof input.officialAssetEligible === "boolean"
        ? input.officialAssetEligible
        : Boolean(input.humanReviewStatus?.officialAssetEligible),
    latestReviewDecision:
      input.latestReviewDecision ||
      input.humanReviewStatus?.decision ||
      null,
    contractSummary: input.contractSummary || {},
    telemetrySummary: input.telemetrySummary || {},
    warnings,
    errors,
    recommendations,
  };
}

function buildSummaryText(report) {
  if (report.status === CERTIFICATION_STATUSES.PASS) {
    return [
      "YIMMA OS CERTIFICATION PASS",
      `Run ID: ${report.certificationRunId}`,
      `Mission ID: ${report.missionId || "n/a"}`,
      `Status: ${report.contractSummary.missionStatus || "n/a"}`,
      `Artifacts: ${report.artifactCount}`,
      `Execution Mode: ${report.executionMode || "n/a"}`,
      `Quality Status: ${report.qualityAssessment?.qualityStatus || "n/a"}`,
      `Provider Tier: ${report.qualityAssessment?.providerQualityTier || "n/a"}`,
      `Review Required: ${report.qualityAssessment ? String(report.qualityAssessment.requiresHumanReview) : "n/a"}`,
      `Recommended Action: ${report.qualityAssessment?.recommendedAction || "n/a"}`,
      `Human Review Status: ${report.humanReviewStatus?.reviewed ? "reviewed" : "not_reviewed"}`,
      `Publication Status: ${report.publicationStatus}`,
      `Official Asset Eligible: ${String(report.officialAssetEligible)}`,
      `Latest Review Decision: ${report.latestReviewDecision || "n/a"}`,
      `Timeline Events: ${report.timelineEventCount}`,
      `Duration: ${report.telemetrySummary.totalDurationMs || 0} ms`,
    ].join("\n");
  }

  const failedCheck =
    (report.checks || []).find((check) => check.status === CERTIFICATION_STATUSES.FAIL) ||
    (report.checks || []).find((check) => check.status === CERTIFICATION_STATUSES.WARN) ||
    null;
  return [
    `YIMMA OS CERTIFICATION ${report.status}`,
    `Run ID: ${report.certificationRunId}`,
    `Failed Check: ${failedCheck ? failedCheck.name : "unknown"}`,
    `Reason: ${failedCheck ? failedCheck.error || "failed" : "unknown"}`,
  ].join("\n");
}

module.exports = {
  buildCertificationReport,
  buildSummaryText,
};
