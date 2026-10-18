"use strict";

const { validateProviderExecutionPlan } = require("../provider-manager/providerValidation");
const { validateRenderRequest } = require("../render-brain/validation");
const {
  PROVIDER_EXECUTION_RESULT_CONTRACT_NAME,
  PROVIDER_EXECUTION_RESULT_CONTRACT_VERSION,
  PROVIDER_ADAPTER_PRODUCER,
  PROVIDER_EXECUTION_RESULT_STATUS,
  FORBIDDEN_ADAPTER_TERMS,
  REQUIRED_ADAPTER_METHODS,
} = require("./types");
const {
  InvalidProviderAdapterError,
  ProviderAdapterCapabilityMismatchError,
} = require("./providerAdapterErrors");

function clone(value) {
  return JSON.parse(JSON.stringify(value));
}

function assert(condition, message, ErrorType = Error) {
  if (!condition) {
    throw new ErrorType(message);
  }
}

function isPlainObject(value) {
  return Boolean(value) && typeof value === "object" && !Array.isArray(value);
}

function assertPlainObject(value, label, ErrorType = Error) {
  assert(isPlainObject(value), `${label} must be a plain object`, ErrorType);
}

function assertArray(value, label, ErrorType = Error) {
  assert(Array.isArray(value), `${label} must be an array`, ErrorType);
}

function assertNonEmptyString(value, label, ErrorType = Error) {
  assert(typeof value === "string" && value.trim().length > 0, `${label} must be a non-empty string`, ErrorType);
}

function assertIsoDateString(value, label, ErrorType = Error) {
  assert(typeof value === "string" && !Number.isNaN(Date.parse(value)), `${label} must be an ISO-compatible date string`, ErrorType);
}

function scanForForbiddenTerms(value, hits) {
  if (typeof value === "string") {
    const lower = value.toLowerCase();
    for (const term of FORBIDDEN_ADAPTER_TERMS) {
      if (lower.includes(term)) {
        hits.push(term);
      }
    }
    if (lower.includes("http://") || lower.includes("https://")) {
      hits.push("url");
    }
    return;
  }

  if (Array.isArray(value)) {
    value.forEach((entry) => scanForForbiddenTerms(entry, hits));
    return;
  }

  if (isPlainObject(value)) {
    for (const [key, entry] of Object.entries(value)) {
      const lowerKey = key.toLowerCase();
      const normalizedKey = lowerKey.replace(/[^a-z0-9]/g, "");
      for (const term of FORBIDDEN_ADAPTER_TERMS) {
        const normalizedTerm = term.replace(/[^a-z0-9]/g, "");
        if (normalizedTerm && normalizedKey.includes(normalizedTerm)) {
          hits.push(term);
        }
      }
      assert(!lowerKey.includes("apikey"), `Provider Adapter output must not include secret-bearing fields: ${key}`);
      assert(!lowerKey.includes("providerpayload"), `Provider Adapter output must not include provider payload fields: ${key}`);
      assert(!lowerKey.includes("rawprompt"), `Provider Adapter output must not include raw prompt fields: ${key}`);
      assert(!lowerKey.includes("apiurl"), `Provider Adapter output must not include API URL fields: ${key}`);
      scanForForbiddenTerms(entry, hits);
    }
  }
}

function validateAdapter(adapter) {
  assertPlainObject(adapter, "adapter", InvalidProviderAdapterError);
  assertNonEmptyString(adapter.adapterId, "adapter.adapterId", InvalidProviderAdapterError);
  assertNonEmptyString(adapter.adapterVersion, "adapter.adapterVersion", InvalidProviderAdapterError);
  assertArray(adapter.supportedCapabilities, "adapter.supportedCapabilities", InvalidProviderAdapterError);
  assert(typeof adapter.networkExecutionEnabled === "boolean", "adapter.networkExecutionEnabled must be boolean", InvalidProviderAdapterError);
  assert(adapter.networkExecutionEnabled === false, "Adapters must not enable network execution by default", InvalidProviderAdapterError);
  for (const methodName of REQUIRED_ADAPTER_METHODS) {
    assert(typeof adapter[methodName] === "function", `adapter must implement ${methodName}()`, InvalidProviderAdapterError);
  }
  const contaminationHits = [];
  scanForForbiddenTerms(
    {
      adapterId: adapter.adapterId,
      adapterVersion: adapter.adapterVersion,
      supportedCapabilities: adapter.supportedCapabilities,
      metadata: adapter.metadata || {},
    },
    contaminationHits
  );
  assert(contaminationHits.length === 0, `Adapter contains forbidden contamination: ${[...new Set(contaminationHits)].join(", ")}`, InvalidProviderAdapterError);
  return adapter;
}

function validateExecutionInputs(providerExecutionPlan, renderRequest, adapter) {
  const validatedPlan = validateProviderExecutionPlan(providerExecutionPlan);
  const validatedRequest = validateRenderRequest(renderRequest);
  validateAdapter(adapter);
  const missingCapabilities = validatedPlan.requiredCapabilities.filter(
    (capabilityId) => !adapter.supportedCapabilities.includes(capabilityId)
  );
  assert(
    missingCapabilities.length === 0,
    `Adapter ${adapter.adapterId} does not satisfy required capabilities: ${missingCapabilities.join(", ")}`,
    ProviderAdapterCapabilityMismatchError
  );
  return {
    providerExecutionPlan: validatedPlan,
    renderRequest: validatedRequest,
    adapter,
  };
}

function validateProviderExecutionResult(result) {
  assertPlainObject(result, "providerExecutionResult");
  assert(result.contractName === PROVIDER_EXECUTION_RESULT_CONTRACT_NAME, `ProviderExecutionResult.contractName must be ${PROVIDER_EXECUTION_RESULT_CONTRACT_NAME}`);
  assert(result.contractVersion === PROVIDER_EXECUTION_RESULT_CONTRACT_VERSION, `ProviderExecutionResult.contractVersion must be ${PROVIDER_EXECUTION_RESULT_CONTRACT_VERSION}`);
  assert(result.producer === PROVIDER_ADAPTER_PRODUCER, `ProviderExecutionResult.producer must be ${PROVIDER_ADAPTER_PRODUCER}`);
  assertNonEmptyString(result.providerExecutionResultId, "providerExecutionResult.providerExecutionResultId");
  assertNonEmptyString(result.providerExecutionPlanId, "providerExecutionResult.providerExecutionPlanId");
  assertNonEmptyString(result.renderRequestId, "providerExecutionResult.renderRequestId");
  assertNonEmptyString(result.adapterId, "providerExecutionResult.adapterId");
  assertNonEmptyString(result.adapterVersion, "providerExecutionResult.adapterVersion");
  assert(Object.values(PROVIDER_EXECUTION_RESULT_STATUS).includes(result.status), "providerExecutionResult.status must be valid");
  assertIsoDateString(result.startedAt, "providerExecutionResult.startedAt");
  assert(result.completedAt == null || typeof result.completedAt === "string", "providerExecutionResult.completedAt must be null or string");
  if (typeof result.completedAt === "string") {
    assertIsoDateString(result.completedAt, "providerExecutionResult.completedAt");
  }
  assertArray(result.mediaOutputs, "providerExecutionResult.mediaOutputs");
  assertArray(result.normalizedAssets, "providerExecutionResult.normalizedAssets");
  assertPlainObject(result.qualitySignals || {}, "providerExecutionResult.qualitySignals");
  assertPlainObject(result.providerMetadata || {}, "providerExecutionResult.providerMetadata");
  if (result.qualityAssessment != null) {
    assertPlainObject(result.qualityAssessment, "providerExecutionResult.qualityAssessment");
    assertNonEmptyString(result.qualityAssessment.qualityStatus, "providerExecutionResult.qualityAssessment.qualityStatus");
    assertNonEmptyString(result.qualityAssessment.providerQualityTier, "providerExecutionResult.qualityAssessment.providerQualityTier");
    assert(typeof result.qualityAssessment.identityConfidence === "number", "providerExecutionResult.qualityAssessment.identityConfidence must be numeric");
    assert(typeof result.qualityAssessment.educationalConfidence === "number", "providerExecutionResult.qualityAssessment.educationalConfidence must be numeric");
    assert(typeof result.qualityAssessment.sceneCompleteness === "number", "providerExecutionResult.qualityAssessment.sceneCompleteness must be numeric");
    assert(typeof result.qualityAssessment.providerConfidence === "number", "providerExecutionResult.qualityAssessment.providerConfidence must be numeric");
    assert(typeof result.qualityAssessment.requiresHumanReview === "boolean", "providerExecutionResult.qualityAssessment.requiresHumanReview must be boolean");
    assertNonEmptyString(result.qualityAssessment.recommendedAction, "providerExecutionResult.qualityAssessment.recommendedAction");
  }
  assertArray(result.errors || [], "providerExecutionResult.errors");
  assertArray(result.warnings || [], "providerExecutionResult.warnings");
  assertPlainObject(result.provenance || {}, "providerExecutionResult.provenance");
  assertPlainObject(result.explanation || {}, "providerExecutionResult.explanation");

  for (const output of result.mediaOutputs) {
    assertPlainObject(output, "providerExecutionResult.mediaOutputs[]");
    assertNonEmptyString(output.mediaType, "mediaOutput.mediaType");
    assert(output.uri === null || typeof output.uri === "string", "mediaOutput.uri must be null or string");
    assert(typeof output.mock === "boolean", "mediaOutput.mock must be boolean");
    assertNonEmptyString(output.description, "mediaOutput.description");
  }

  for (const asset of result.normalizedAssets) {
    assertPlainObject(asset, "providerExecutionResult.normalizedAssets[]");
    assertNonEmptyString(asset.assetId, "normalizedAsset.assetId");
    assertNonEmptyString(asset.mediaType, "normalizedAsset.mediaType");
    assert(asset.uri === null || typeof asset.uri === "string", "normalizedAsset.uri must be null or string");
    assert(typeof asset.mock === "boolean", "normalizedAsset.mock must be boolean");
  }

  const contaminationHits = [];
  scanForForbiddenTerms(result, contaminationHits);
  assert(contaminationHits.length === 0, `ProviderExecutionResult contains forbidden contamination: ${[...new Set(contaminationHits)].join(", ")}`);
  return clone(result);
}

module.exports = {
  clone,
  assert,
  isPlainObject,
  assertPlainObject,
  assertArray,
  assertNonEmptyString,
  assertIsoDateString,
  scanForForbiddenTerms,
  validateAdapter,
  validateExecutionInputs,
  validateProviderExecutionResult,
};
