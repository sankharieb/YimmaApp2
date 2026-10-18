"use strict";

const { CHANNEL_SUPPORT } = require("./localExecutorCapability");

function assertPlainObject(value, label) {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    throw new Error(`${label}_MUST_BE_OBJECT`);
  }
}

function assertArray(value, label) {
  if (!Array.isArray(value)) {
    throw new Error(`${label}_MUST_BE_ARRAY`);
  }
}

function validateLocalVisualModelAdapter(adapter) {
  assertPlainObject(adapter, "LOCAL_VISUAL_MODEL_ADAPTER");
  const requiredStringFields = [
    "adapterId",
    "adapterVersion",
    "runtimeBackend",
    "modelFamily",
    "localModelIdentifier",
  ];
  requiredStringFields.forEach((field) => {
    if (typeof adapter[field] !== "string" || adapter[field].trim().length === 0) {
      throw new Error(`LOCAL_VISUAL_MODEL_ADAPTER_${field.toUpperCase()}_REQUIRED`);
    }
  });

  assertArray(adapter.supportedConditioningChannels, "LOCAL_VISUAL_MODEL_ADAPTER_SUPPORTED_CHANNELS");
  assertArray(adapter.translatedConditioningChannels, "LOCAL_VISUAL_MODEL_ADAPTER_TRANSLATED_CHANNELS");
  assertArray(adapter.unsupportedConditioningChannels, "LOCAL_VISUAL_MODEL_ADAPTER_UNSUPPORTED_CHANNELS");
  assertArray(adapter.precisionModes, "LOCAL_VISUAL_MODEL_ADAPTER_PRECISION_MODES");
  assertPlainObject(adapter.hardwareRequirements, "LOCAL_VISUAL_MODEL_ADAPTER_HARDWARE_REQUIREMENTS");

  if (typeof adapter.prepareExecution !== "function") {
    throw new Error("LOCAL_VISUAL_MODEL_ADAPTER_PREPARE_EXECUTION_REQUIRED");
  }
  if (typeof adapter.runCapabilityProbe !== "function") {
    throw new Error("LOCAL_VISUAL_MODEL_ADAPTER_RUN_CAPABILITY_PROBE_REQUIRED");
  }
  if (typeof adapter.normalizeProbeResult !== "function") {
    throw new Error("LOCAL_VISUAL_MODEL_ADAPTER_NORMALIZE_PROBE_RESULT_REQUIRED");
  }

  return true;
}

function buildChannelSupportMap(channelSupport) {
  const result = {};
  Object.entries(channelSupport || {}).forEach(([channel, support]) => {
    if (![CHANNEL_SUPPORT.DIRECT, CHANNEL_SUPPORT.ADAPTED, CHANNEL_SUPPORT.UNSUPPORTED].includes(support)) {
      throw new Error(`LOCAL_VISUAL_MODEL_ADAPTER_INVALID_CHANNEL_SUPPORT:${channel}`);
    }
    result[channel] = support;
  });
  return result;
}

function createLocalVisualModelAdapter(definition) {
  const channelSupport = buildChannelSupportMap(definition.channelSupport);
  const adapter = {
    adapterId: definition.adapterId,
    adapterVersion: definition.adapterVersion,
    runtimeBackend: definition.runtimeBackend,
    modelFamily: definition.modelFamily,
    localModelIdentifier: definition.localModelIdentifier,
    supportsLocalExecution: definition.supportsLocalExecution === true,
    supportsOfflineExecution: definition.supportsOfflineExecution === true,
    supportedConditioningChannels: Object.entries(channelSupport)
      .filter(([, support]) => support === CHANNEL_SUPPORT.DIRECT)
      .map(([channel]) => channel)
      .sort(),
    translatedConditioningChannels: Object.entries(channelSupport)
      .filter(([, support]) => support === CHANNEL_SUPPORT.ADAPTED)
      .map(([channel]) => channel)
      .sort(),
    unsupportedConditioningChannels: Object.entries(channelSupport)
      .filter(([, support]) => support === CHANNEL_SUPPORT.UNSUPPORTED)
      .map(([channel]) => channel)
      .sort(),
    precisionModes: [...(definition.precisionModes || [])],
    hardwareRequirements: { ...(definition.hardwareRequirements || {}) },
    prepareExecution(input) {
      return {
        adapterId: definition.adapterId,
        runtimeBackend: definition.runtimeBackend,
        localModelIdentifier: definition.localModelIdentifier,
        conditioningChannels: input.conditioningChannels,
        translationPlan: input.translationPlan,
      };
    },
    runCapabilityProbe: definition.runCapabilityProbe,
    normalizeProbeResult: definition.normalizeProbeResult,
    channelSupport,
  };

  validateLocalVisualModelAdapter(adapter);
  return adapter;
}

module.exports = {
  CHANNEL_SUPPORT,
  validateLocalVisualModelAdapter,
  createLocalVisualModelAdapter,
};
