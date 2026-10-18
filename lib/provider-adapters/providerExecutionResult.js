"use strict";

const {
  PROVIDER_EXECUTION_RESULT_CONTRACT_NAME,
  PROVIDER_EXECUTION_RESULT_CONTRACT_VERSION,
  PROVIDER_ADAPTER_PRODUCER,
} = require("./types");
const { validateProviderExecutionResult } = require("./providerExecutionValidator");

function createProviderExecutionResult({
  providerExecutionPlan,
  renderRequest,
  adapter,
  status,
  mediaOutputs,
  normalizedAssets,
  qualitySignals,
  providerMetadata,
  errors,
  warnings,
  provenance,
  explanation,
  startedAt,
  completedAt,
}) {
  const result = {
    contractName: PROVIDER_EXECUTION_RESULT_CONTRACT_NAME,
    contractVersion: PROVIDER_EXECUTION_RESULT_CONTRACT_VERSION,
    producedAt: completedAt || startedAt,
    producer: PROVIDER_ADAPTER_PRODUCER,
    providerExecutionResultId: `${providerExecutionPlan.providerExecutionPlanId}_result_${Date.now()}`,
    providerExecutionPlanId: providerExecutionPlan.providerExecutionPlanId,
    renderRequestId: renderRequest.renderRequestId,
    adapterId: adapter.adapterId,
    adapterVersion: adapter.adapterVersion,
    status,
    startedAt,
    completedAt,
    mediaOutputs,
    normalizedAssets,
    qualitySignals,
    providerMetadata,
    errors,
    warnings,
    provenance,
    explanation,
  };
  return validateProviderExecutionResult(result);
}

module.exports = {
  createProviderExecutionResult,
};
