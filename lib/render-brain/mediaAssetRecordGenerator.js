"use strict";

const {
  MEDIA_ASSET_RECORD_CONTRACT_NAME,
  MEDIA_ASSET_RECORD_CONTRACT_VERSION,
  RENDER_BRAIN_PRODUCER,
  ASSET_STATUS,
} = require("./types");

function createMediaAssetRecord(renderPlan, renderRequest, qualityReport) {
  const timestamp = new Date().toISOString();
  return {
    contractName: MEDIA_ASSET_RECORD_CONTRACT_NAME,
    contractVersion: MEDIA_ASSET_RECORD_CONTRACT_VERSION,
    producedAt: timestamp,
    producer: RENDER_BRAIN_PRODUCER,
    assetId: `${renderPlan.renderPlanId}_asset_${Date.now()}`,
    renderPlanId: renderPlan.renderPlanId,
    renderRequestId: renderRequest.renderRequestId,
    mediaType: renderRequest.mediaType,
    uri: null,
    format: null,
    duration: null,
    dimensions: null,
    qualityReportId: qualityReport.qualityReportId,
    provenance: {
      directionBlueprintId: renderPlan.directionBlueprintId,
      characterPerformanceId: renderPlan.characterPerformanceId,
      generatedAt: timestamp,
      planningOnly: true,
    },
    createdAt: timestamp,
    status: ASSET_STATUS.PENDING,
  };
}

module.exports = {
  createMediaAssetRecord,
};
