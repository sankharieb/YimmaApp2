"use strict";

const {
  REVIEW_DECISIONS,
  REVIEW_REASONS,
  PUBLICATION_STATUSES,
} = require("./reviewTypes");

function deriveAssetEligibility(decision, reasons = []) {
  if (decision === REVIEW_DECISIONS.APPROVED) {
    if (reasons.includes(REVIEW_REASONS.APPROVED_FOR_PRODUCTION)) {
      return {
        officialAssetEligible: true,
        publicationStatus: PUBLICATION_STATUSES.PRODUCTION_APPROVED,
      };
    }
    return {
      officialAssetEligible: false,
      publicationStatus: PUBLICATION_STATUSES.PROTOTYPE_ONLY,
    };
  }

  if (decision === REVIEW_DECISIONS.REJECTED) {
    return {
      officialAssetEligible: false,
      publicationStatus: PUBLICATION_STATUSES.REJECTED,
    };
  }

  if (decision === REVIEW_DECISIONS.REGENERATE) {
    return {
      officialAssetEligible: false,
      publicationStatus: PUBLICATION_STATUSES.REGENERATION_REQUESTED,
    };
  }

  if (decision === REVIEW_DECISIONS.PROVIDER_UPGRADE_REQUIRED) {
    return {
      officialAssetEligible: false,
      publicationStatus: PUBLICATION_STATUSES.PROVIDER_UPGRADE_REQUIRED,
    };
  }

  return {
    officialAssetEligible: false,
    publicationStatus: PUBLICATION_STATUSES.NOT_REVIEWED,
  };
}

module.exports = {
  deriveAssetEligibility,
};
