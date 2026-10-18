"use strict";

const { validateProviderExecutionResult } = require("../providerExecutionValidator");
const { createOpenAiClient } = require("./openaiClient");
const { translateOpenAiImageRequest, translateOpenAiSceneImageRequest } = require("./openaiRequestTranslator");
const { normalizeOpenAiResponse, normalizeOpenAiMultiSceneResponse } = require("./openaiResponseNormalizer");
const {
  resolveYimmaMascotReferencePackage,
  YIMMA_IDENTITY_FIDELITY_IMPLEMENTATION_VERSION,
  PROVIDER_ROLE_ENFORCEMENT,
} = require("./yimmaStudioMascotReferenceResolver");
const {
  createLearnerCanonicalReferenceResolver,
} = require("./learnerCanonicalReferenceResolver");
const {
  LEARNER_CONTINUITY_IMPLEMENTATION_VERSION,
} = require("../../learner-identity/learnerVisualIdentityContract");

const INTEGRATED_LESSON_PROFILE_ID = "provider_profile_openai_lesson_integrated_scene_v1";

function resolveExecutionMode(providerExecutionPlan) {
  if (String(process.env.ADAPTER_OVERRIDE || "").trim().toLowerCase() === "openai_scene_image") {
    return "openai_scene_image_v1";
  }
  if (providerExecutionPlan.selectedProviderProfileId === "provider_profile_openai_scene_image_v1") {
    return "openai_scene_image_v1";
  }
  if (providerExecutionPlan.selectedProviderProfileId === INTEGRATED_LESSON_PROFILE_ID) {
    return "openai_scene_image_v1";
  }
  return "openai_image_v1";
}

function isolateSceneRenderRequest(renderRequest, sceneRequest, sceneIndex) {
  return {
    ...renderRequest,
    sceneRequests: [{ ...sceneRequest }],
    qualityVerificationHints: {
      ...(renderRequest.qualityVerificationHints || {}),
      sceneCount: 1,
    },
    scenePreparation: {
      parentRenderRequestId: renderRequest.renderRequestId,
      sceneId: sceneRequest.sceneId,
      sceneIndex,
      sceneOrder: Number.isInteger(sceneRequest.order) ? sceneRequest.order : sceneIndex + 1,
    },
  };
}

function createOpenAiProviderAdapter(options = {}) {
  const client = options.client || createOpenAiClient({
    apiKey: options.apiKey,
    endpoint: options.endpoint,
    fetchImpl: options.fetchImpl,
  });
  const resolveMascotReferencePackage =
    options.resolveYimmaMascotReferencePackage || resolveYimmaMascotReferencePackage;
  const learnerReferenceResolver =
    options.learnerReferenceResolver || createLearnerCanonicalReferenceResolver({
      projectRoot: options.projectRoot,
      assetRegistry: options.assetRegistry,
    });

  function resolveIntegratedReferencePackage(providerExecutionPlan, renderRequest) {
    const yimmaReference = resolveMascotReferencePackage(renderRequest, {
      projectRoot: options.projectRoot,
      maxReferenceImages: 4,
      identitySafeActionGuidePolicy: options.identitySafeActionGuidePolicy,
    });
    const sceneRequest = renderRequest.sceneRequests?.[0];
    const learnerOnScreenRequired = sceneRequest?.learnerOnScreenRequired !== false;
    if (!renderRequest.learnerVisualIdentity || !learnerOnScreenRequired) {
      return yimmaReference;
    }
    const learnerReference = learnerReferenceResolver.resolve(renderRequest);
    const selectedReferences = [...yimmaReference.selectedReferences, learnerReference];
    const maxReferenceImages = providerExecutionPlan.referencePolicy?.maxReferenceImages;
    if (!Number.isInteger(maxReferenceImages) || maxReferenceImages < selectedReferences.length) {
      const error = new Error(
        `[openaiAdapter] Provider profile cannot carry the integrated Yimma and learner reference package: ${selectedReferences.length} > ${maxReferenceImages || 0}`
      );
      error.code = "OPENAI_INTEGRATED_REFERENCE_CAPACITY_EXCEEDED";
      throw error;
    }
    return {
      ...yimmaReference,
      packageVersion: "yimma_canonical_identity_sheet_learner_reference_package_v1",
      implementationVersion: YIMMA_IDENTITY_FIDELITY_IMPLEMENTATION_VERSION,
      identityFidelityImplementationVersion: YIMMA_IDENTITY_FIDELITY_IMPLEMENTATION_VERSION,
      learnerContinuityImplementationVersion: LEARNER_CONTINUITY_IMPLEMENTATION_VERSION,
      providerRoleEnforcement: PROVIDER_ROLE_ENFORCEMENT,
      selectedReferences,
      learner: [learnerReference],
      learnerVisualIdentity: { ...renderRequest.learnerVisualIdentity },
      referenceImageType: "yimma_learner_integrated_reference_package",
    };
  }

  function prepareSingleSceneExecution(providerExecutionPlan, renderRequest, sceneIndex = 0) {
    const executionMode = resolveExecutionMode(providerExecutionPlan);
    const characterRenderProfile = providerExecutionPlan.characterRenderProfile || null;
    const sceneRequest = renderRequest.sceneRequests[0];
    const sceneOrder = Number.isInteger(sceneRequest.order) ? sceneRequest.order : sceneIndex + 1;
    const reference = executionMode === "openai_scene_image_v1"
      ? resolveIntegratedReferencePackage(providerExecutionPlan, renderRequest)
      : null;
    console.log("[OpenAIAdapter] mode:", executionMode);
    console.log("[OpenAIAdapter] reference image used:", Boolean(reference));
    console.log(
      "[OpenAIAdapter] branch selected:",
      executionMode === "openai_scene_image_v1" ? "scene_image" : "environment_image"
    );
    if (reference) {
      console.log("[OpenAIAdapter] canonical identity sheet exists:", reference.identitySheetExists);
      console.log("[OpenAIAdapter] primary reference path:", reference.primaryReferenceAbsolutePath);
      console.log("[OpenAIAdapter] primary reference id:", reference.primaryReferenceId);
      console.log(
        "[OpenAIAdapter] selected reference ids:",
        reference.selectedReferences.map((entry) => entry.id)
      );
    }
    if (characterRenderProfile) {
      console.log("[CharacterLibrary] render profile characterId:", characterRenderProfile.characterId);
      console.log("[CharacterLibrary] render profile assetVersion:", characterRenderProfile.assetVersion);
      console.log(
        "[CharacterLibrary] render profile quality tier:",
        characterRenderProfile.renderQuality?.requestedQualityTier || null
      );
    }

    return {
      providerExecutionPlan,
      renderRequest,
      parentRenderRequestId: renderRequest.scenePreparation?.parentRenderRequestId || renderRequest.renderRequestId,
      sceneId: sceneRequest.sceneId,
      sceneIndex,
      sceneOrder,
      sourcePoseId: sceneRequest.sourcePoseId || null,
      poseSemantic: sceneRequest.poseSemantic || sceneRequest.actionSemantic || null,
      sourceExpressionId: sceneRequest.sourceExpressionId || null,
      expressionSemantic: sceneRequest.expressionSemantic || null,
      requestMode: executionMode === "openai_scene_image_v1" ? "scene_image" : "environment_image",
      requestPayload:
        executionMode === "openai_scene_image_v1"
          ? translateOpenAiSceneImageRequest(providerExecutionPlan, renderRequest, { reference })
          : translateOpenAiImageRequest(providerExecutionPlan, renderRequest),
      reference,
      characterRenderProfile,
      startedAt: new Date().toISOString(),
    };
  }

  const adapter = {
    adapterId: "openai_provider_adapter_v1",
    adapterVersion: "1.0.0",
    supportedCapabilities: [
      "image_generation",
      "animation",
      "video",
      "reference_character",
      "consistent_character",
      "transparent_layers",
      "scene_generation",
      "upscaling",
      "sensory_safe_output",
      "provenance_tracking",
      "quality_review",
    ],
    networkExecutionEnabled: false,
    metadata: {
      mode: "openai_images_api",
    },

    validateExecutionPlan(providerExecutionPlan, renderRequest) {
      if (providerExecutionPlan.renderRequestId !== renderRequest.renderRequestId) {
        throw new Error("ProviderExecutionPlan and RenderRequest mismatch");
      }
      return true;
    },

    prepareExecution(providerExecutionPlan, renderRequest) {
      if (!Array.isArray(renderRequest.sceneRequests) || renderRequest.sceneRequests.length === 0) {
        throw new Error("RenderRequest must include at least one sceneRequest.");
      }
      if (renderRequest.sceneRequests.length === 1) {
        return prepareSingleSceneExecution(providerExecutionPlan, renderRequest, 0);
      }

      const startedAt = new Date().toISOString();
      const sceneExecutions = renderRequest.sceneRequests.map((sceneRequest, sceneIndex) => {
        const isolatedRenderRequest = isolateSceneRenderRequest(renderRequest, sceneRequest, sceneIndex);
        return prepareSingleSceneExecution(providerExecutionPlan, isolatedRenderRequest, sceneIndex);
      });
      return {
        providerExecutionPlan,
        renderRequest,
        parentRenderRequestId: renderRequest.renderRequestId,
        requestMode: "multi_scene",
        preparationMode: "scene_fan_out",
        sceneCount: sceneExecutions.length,
        sceneExecutions,
        startedAt,
      };
    },

    async execute(preparedExecution) {
      if (preparedExecution.requestMode === "multi_scene") {
        const sceneExecutions = [];
        for (const sceneExecution of preparedExecution.sceneExecutions) {
          const response =
            sceneExecution.requestMode === "scene_image"
              ? await client.generateSceneImage(sceneExecution.requestPayload)
              : await client.generateImage(sceneExecution.requestPayload);
          sceneExecutions.push({
            ...sceneExecution,
            completedAt: new Date().toISOString(),
            responseBody: response.body,
            latencyMs: response.latencyMs,
            statusCode: response.statusCode,
          });
        }
        return {
          ...preparedExecution,
          sceneExecutions,
          completedAt: new Date().toISOString(),
        };
      }
      const response =
        preparedExecution.requestMode === "scene_image"
          ? await client.generateSceneImage(preparedExecution.requestPayload)
          : await client.generateImage(preparedExecution.requestPayload);
      return {
        ...preparedExecution,
        completedAt: new Date().toISOString(),
        responseBody: response.body,
        latencyMs: response.latencyMs,
        statusCode: response.statusCode,
      };
    },

    normalizeResult(executedExecution) {
      if (executedExecution.requestMode === "multi_scene") {
        return normalizeOpenAiMultiSceneResponse({
          providerExecutionPlan: executedExecution.providerExecutionPlan,
          renderRequest: executedExecution.renderRequest,
          adapter,
          executedExecution,
        });
      }
      return normalizeOpenAiResponse({
        providerExecutionPlan: executedExecution.providerExecutionPlan,
        renderRequest: executedExecution.renderRequest,
        adapter,
        executedExecution,
      });
    },

    validateResult(result) {
      return validateProviderExecutionResult(result);
    },

    explainExecution(result) {
      return {
        providerExecutionResultId: result.providerExecutionResultId,
        adapterId: result.adapterId,
        status: result.status,
        executionMode: result.providerMetadata?.executionMode || "openai_image_v1",
        explanation: result.explanation,
        warnings: result.warnings,
        provenance: result.provenance,
      };
    },
  };

  return adapter;
}

module.exports = {
  createOpenAiProviderAdapter,
  isolateSceneRenderRequest,
};
