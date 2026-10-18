"use strict";

const PROVIDER_ADAPTER_INTERFACE_VERSION = "1.0.0";
const PROVIDER_EXECUTION_RESULT_CONTRACT_NAME = "ProviderExecutionResult";
const PROVIDER_EXECUTION_RESULT_CONTRACT_VERSION = "1.0.0";
const PROVIDER_ADAPTER_PRODUCER = "provider_adapter_interface";

const PROVIDER_EXECUTION_RESULT_STATUS = Object.freeze({
  PLANNED: "PLANNED",
  PREPARED: "PREPARED",
  EXECUTED: "EXECUTED",
  NORMALIZED: "NORMALIZED",
  FAILED: "FAILED",
  CANCELLED: "CANCELLED",
  MOCKED: "MOCKED",
});

const FORBIDDEN_ADAPTER_TERMS = Object.freeze([
  "api_key",
  "secret",
  "bearer",
  "authorization",
  "raw_prompt",
  "provider_payload",
  "api_url",
]);

const REQUIRED_ADAPTER_METHODS = Object.freeze([
  "validateExecutionPlan",
  "prepareExecution",
  "execute",
  "normalizeResult",
  "validateResult",
  "explainExecution",
]);

module.exports = {
  PROVIDER_ADAPTER_INTERFACE_VERSION,
  PROVIDER_EXECUTION_RESULT_CONTRACT_NAME,
  PROVIDER_EXECUTION_RESULT_CONTRACT_VERSION,
  PROVIDER_ADAPTER_PRODUCER,
  PROVIDER_EXECUTION_RESULT_STATUS,
  FORBIDDEN_ADAPTER_TERMS,
  REQUIRED_ADAPTER_METHODS,
};
