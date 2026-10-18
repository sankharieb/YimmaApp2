"use strict";

const { APPROVAL_STATUS } = require("./types");
const { assertPlainObject } = require("./validation");

function createApprovalEngine() {
  function evaluateQuality(qualityReport) {
    assertPlainObject(qualityReport, "qualityReport");
    if (qualityReport.status === "passed") {
      return {
        qualityStatus: APPROVAL_STATUS.AUTO_APPROVED,
        eligibleForApproval: true,
        reason: "QualityReport passed deterministic preflight checks.",
      };
    }
    if (qualityReport.status === "manual_review") {
      return {
        qualityStatus: APPROVAL_STATUS.REQUIRES_REVIEW,
        eligibleForApproval: false,
        reason: "QualityReport requires manual review before approval.",
      };
    }
    return {
      qualityStatus: APPROVAL_STATUS.REJECTED,
      eligibleForApproval: false,
      reason: "QualityReport failed deterministic preflight checks.",
    };
  }

  return {
    evaluateQuality,
  };
}

module.exports = {
  createApprovalEngine,
};
