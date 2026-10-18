"use strict";

const fs = require("fs");
const path = require("path");
const { createProviderExecutionResult } = require("./providerExecutionResult");
const { validateProviderExecutionResult, clone } = require("./providerExecutionValidator");
const { PROVIDER_EXECUTION_RESULT_STATUS } = require("./types");

function ensureDir(dirPath) {
  fs.mkdirSync(dirPath, { recursive: true });
}

function writeJson(filePath, value) {
  ensureDir(path.dirname(filePath));
  fs.writeFileSync(filePath, `${JSON.stringify(value, null, 2)}\n`);
}

function createLocalMockProviderAdapter(options = {}) {
  const mockResultsRoot = path.resolve(options.mockResultsRoot || path.join(process.cwd(), "data", "provider-adapters", "mock-results"));
  ensureDir(mockResultsRoot);

  function getMockResultPath(providerExecutionPlanId) {
    return path.join(mockResultsRoot, `${providerExecutionPlanId}.json`);
  }

  const adapter = {
    adapterId: "local_mock_provider_adapter_v1",
    adapterVersion: "1.0.0",
    supportedCapabilities: [
      "image_generation",
      "animation",
      "video",
      "reference_character",
      "consistent_character",
      "transparent_layers",
      "audio",
      "lip_sync",
      "camera_motion",
      "scene_editing",
      "scene_continuity",
      "upscaling",
      "accessibility_captions",
      "sensory_safe_output",
      "provenance_tracking",
      "quality_review",
    ],
    networkExecutionEnabled: false,
    metadata: {
      mode: "local_mock_only",
    },

    validateExecutionPlan(providerExecutionPlan, renderRequest) {
      if (providerExecutionPlan.renderRequestId !== renderRequest.renderRequestId) {
        throw new Error("ProviderExecutionPlan and RenderRequest mismatch");
      }
      return true;
    },

    prepareExecution(providerExecutionPlan, renderRequest) {
      const startedAt = new Date().toISOString();
      return {
        providerExecutionPlan: clone(providerExecutionPlan),
        renderRequest: clone(renderRequest),
        startedAt,
        preparationStatus: PROVIDER_EXECUTION_RESULT_STATUS.PREPARED,
      };
    },

    execute(preparedExecution) {
      const completedAt = new Date().toISOString();
      const mockPayload = {
        providerExecutionPlanId: preparedExecution.providerExecutionPlan.providerExecutionPlanId,
        renderRequestId: preparedExecution.renderRequest.renderRequestId,
        adapterId: adapter.adapterId,
        startedAt: preparedExecution.startedAt,
        completedAt,
        mediaOutputs: [
          {
            mediaType: preparedExecution.providerExecutionPlan.explanation?.sourceReferences?.selectedMediaType || "UNKNOWN",
            uri: null,
            mock: true,
            description: "Mock provider output for contract validation only.",
          },
        ],
      };
      writeJson(getMockResultPath(preparedExecution.providerExecutionPlan.providerExecutionPlanId), mockPayload);
      return {
        ...preparedExecution,
        completedAt,
        rawExecution: mockPayload,
      };
    },

    normalizeResult(executedExecution) {
      const result = createProviderExecutionResult({
        providerExecutionPlan: executedExecution.providerExecutionPlan,
        renderRequest: executedExecution.renderRequest,
        adapter,
        status: PROVIDER_EXECUTION_RESULT_STATUS.MOCKED,
        startedAt: executedExecution.startedAt,
        completedAt: executedExecution.completedAt,
        mediaOutputs: executedExecution.rawExecution.mediaOutputs,
        normalizedAssets: executedExecution.rawExecution.mediaOutputs.map((output, index) => ({
          assetId: `${executedExecution.providerExecutionPlan.providerExecutionPlanId}_mock_asset_${index + 1}`,
          mediaType: output.mediaType,
          uri: output.uri,
          mock: true,
          description: output.description,
        })),
        qualitySignals: {
          validationMode: "mock_only",
          contractSafe: true,
        },
        providerMetadata: {
          mock: true,
          executionMode: "local_contract_validation",
        },
        errors: [],
        warnings: ["No real provider execution occurred."],
        provenance: {
          mock: true,
          sourcePlanId: executedExecution.providerExecutionPlan.providerExecutionPlanId,
          sourceRequestId: executedExecution.renderRequest.renderRequestId,
        },
        explanation: {
          summary: "Local mock adapter produced deterministic contract-only outputs.",
          executionMode: "mock",
        },
      });
      return result;
    },

    validateResult(result) {
      return validateProviderExecutionResult(result);
    },

    explainExecution(result) {
      return {
        providerExecutionResultId: result.providerExecutionResultId,
        adapterId: result.adapterId,
        status: result.status,
        explanation: result.explanation,
        warnings: result.warnings,
        provenance: result.provenance,
      };
    },
  };

  return adapter;
}

module.exports = {
  createLocalMockProviderAdapter,
};
