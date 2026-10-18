"use strict";

const fs = require("fs");
const path = require("path");
const { createProviderAdapterRegistry } = require("./providerAdapterRegistry");
const { validateExecutionInputs, validateProviderExecutionResult, clone } = require("./providerExecutionValidator");
const { createLocalMockProviderAdapter } = require("./localMockProviderAdapter");
const { createOpenAiProviderAdapter } = require("./openai/openaiProviderAdapter");

function ensureDir(dirPath) {
  fs.mkdirSync(dirPath, { recursive: true });
}

function readJson(filePath, fallback) {
  if (!fs.existsSync(filePath)) {
    return clone(fallback);
  }
  return JSON.parse(fs.readFileSync(filePath, "utf8"));
}

function writeJson(filePath, value) {
  ensureDir(path.dirname(filePath));
  fs.writeFileSync(filePath, `${JSON.stringify(value, null, 2)}\n`);
}

function createProviderAdapterInterface(options = {}) {
  const dataRoot = path.resolve(options.dataRoot || path.join(process.cwd(), "data", "provider-adapters"));
  const executionsRoot = path.join(dataRoot, "executions");
  const mockResultsRoot = path.join(dataRoot, "mock-results");
  ensureDir(executionsRoot);
  ensureDir(mockResultsRoot);

  const providerAdapterRegistry = options.providerAdapterRegistry || createProviderAdapterRegistry();
  if (options.seedDefaultAdapter !== false) {
    const existing = providerAdapterRegistry.listAdapters();
    if (!existing.some((adapter) => adapter.adapterId === "local_mock_provider_adapter_v1")) {
      providerAdapterRegistry.registerAdapter(
        createLocalMockProviderAdapter({
          mockResultsRoot,
        })
      );
    }
    const openAiAdapterEnabled =
      options.openAiAdapterEnabled != null
        ? Boolean(options.openAiAdapterEnabled)
        : Boolean(process.env.OPENAI_ADAPTER_ENABLED || process.env.OPENAI_API_KEY);
    if (openAiAdapterEnabled && !existing.some((adapter) => adapter.adapterId === "openai_provider_adapter_v1")) {
      providerAdapterRegistry.registerAdapter(
        createOpenAiProviderAdapter({
          apiKey: options.openAiApiKey || process.env.OPENAI_API_KEY || null,
          fetchImpl: options.fetchImpl,
        })
      );
    }
  }

  function getExecutionPath(providerExecutionResultId) {
    return path.join(executionsRoot, `${providerExecutionResultId}.json`);
  }

  function registerProviderAdapter(adapter) {
    return providerAdapterRegistry.registerAdapter(adapter);
  }

  function listProviderAdapters() {
    return providerAdapterRegistry.listAdapters();
  }

  function getProviderAdapter(adapterId) {
    return providerAdapterRegistry.getAdapter(adapterId);
  }

  function resolveAdapterId(providerExecutionPlan, optionsForExecution = {}) {
    if (optionsForExecution.adapterId) {
      return optionsForExecution.adapterId;
    }

    const override = String(process.env.ADAPTER_OVERRIDE || "").trim().toLowerCase();
    if (override === "openai_image") {
      return "openai_provider_adapter_v1";
    }
    if (override === "openai_scene_image") {
      return "openai_provider_adapter_v1";
    }
    if (override === "local_mock") {
      return "local_mock_provider_adapter_v1";
    }

    if (
      providerExecutionPlan.selectedProviderProfileId === "provider_profile_openai_image_v1" ||
      providerExecutionPlan.selectedProviderProfileId === "provider_profile_openai_scene_image_v1" ||
      providerExecutionPlan.selectedProviderProfileId === "provider_profile_openai_lesson_integrated_scene_v1"
    ) {
      return "openai_provider_adapter_v1";
    }

    return "local_mock_provider_adapter_v1";
  }

  async function executeWithAdapter(providerExecutionPlan, renderRequest, optionsForExecution = {}) {
    const adapterId = resolveAdapterId(providerExecutionPlan, optionsForExecution);
    console.log("[ProviderAdapter] adapterId:", adapterId);
    console.log("[ProviderAdapter] executionMode passed into adapter:", providerExecutionPlan.executionMode || null);
    const adapter = providerAdapterRegistry.getAdapter(adapterId);
    const validated = validateExecutionInputs(providerExecutionPlan, renderRequest, adapter);
    adapter.validateExecutionPlan(validated.providerExecutionPlan, validated.renderRequest);
    const prepared = adapter.prepareExecution(validated.providerExecutionPlan, validated.renderRequest, optionsForExecution);
    const executed = await adapter.execute(prepared, optionsForExecution);
    const normalized = adapter.normalizeResult(executed, optionsForExecution);
    const result = adapter.validateResult(normalized);
    const validatedResult = validateProviderExecutionResult(result);
    writeJson(getExecutionPath(validatedResult.providerExecutionResultId), validatedResult);
    return validatedResult;
  }

  function validateProviderExecutionResultPublic(result) {
    return validateProviderExecutionResult(result);
  }

  function explainProviderExecution(providerExecutionResultId) {
    const execution = readJson(getExecutionPath(providerExecutionResultId), null);
    if (!execution) {
      throw new Error(`Provider execution result not found: ${providerExecutionResultId}`);
    }
    const validated = validateProviderExecutionResult(execution);
    const adapter = providerAdapterRegistry.getAdapter(validated.adapterId);
    return adapter.explainExecution(validated);
  }

  return {
    registerProviderAdapter,
    listProviderAdapters,
    getProviderAdapter,
    executeWithAdapter,
    validateProviderExecutionResult: validateProviderExecutionResultPublic,
    explainProviderExecution,
    _internal: {
      dataRoot,
      executionsRoot,
      mockResultsRoot,
      providerAdapterRegistry,
      getExecutionPath,
      resolveAdapterId,
    },
  };
}

module.exports = {
  createProviderAdapterInterface,
};
