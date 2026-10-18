"use strict";

const crypto = require("crypto");
const { Buffer } = require("buffer");
const { createProviderExecutionResult } = require("../providerExecutionResult");
const { PROVIDER_EXECUTION_RESULT_STATUS } = require("../types");

function normalizeProviderImageData(base64Image) {
  const imageBytes = Buffer.from(base64Image, "base64");
  if (imageBytes.length === 0) {
    throw new Error("OpenAI response image data decoded to an empty file.");
  }
  const sha256 = crypto.createHash("sha256").update(imageBytes).digest("hex");
  return {
    imageData: imageBytes.toString("hex"),
    encoding: "hex",
    sha256,
    byteLength: imageBytes.length,
  };
}

function getFirstImagePayload(responseBody) {
  if (!responseBody || !Array.isArray(responseBody.data) || responseBody.data.length === 0) {
    throw new Error("OpenAI response did not include any image data.");
  }
  return responseBody.data[0];
}

function buildSafeScenePreparation(executedExecution) {
  const sceneRequest = executedExecution.renderRequest?.sceneRequests?.[0] || {};
  const learnerIdentity = sceneRequest.learnerOnScreenRequired === false
    ? null
    : executedExecution.renderRequest?.learnerVisualIdentity || sceneRequest.learnerVisualIdentity || null;
  const references = executedExecution.reference?.selectedReferences || [];
  const referencePackage = executedExecution.reference || {};
  const canonicalReference = references.find((entry) => entry.role === "CANONICAL_IDENTITY") || null;
  const learnerReference = references.find((entry) => entry.role === "LEARNER_CANONICAL_IDENTITY") || null;
  const demonstration = sceneRequest.instructionalDemonstration || null;
  return {
    sceneId: executedExecution.sceneId || sceneRequest.sceneId || null,
    sceneOrder: executedExecution.sceneOrder || sceneRequest.order || null,
    renderGoal: sceneRequest.renderGoal || null,
    actionSemantic: sceneRequest.actionSemantic || sceneRequest.poseSemantic || null,
    expressionSemantic: sceneRequest.expressionSemantic || null,
    instructionalModelImplementationVersion: demonstration?.implementationVersion || null,
    yimmaInstructionalRole: demonstration?.instructionalRoles?.yimma || null,
    helperInstructionalRole: demonstration?.instructionalRoles?.helper || null,
    actionOwner: demonstration?.actionOwner || null,
    demonstrationTarget: demonstration?.demonstrationTarget || null,
    demonstrationRegion: demonstration?.demonstrationRegion || null,
    brushOwnership: demonstration?.objectRelationships?.hairbrush
      ? { ...demonstration.objectRelationships.hairbrush }
      : null,
    learnerRole: demonstration?.objectRelationships?.learner?.role || null,
    helperRole: demonstration?.objectRelationships?.helper?.role || null,
    brushOwner: demonstration?.objectRelationships?.hairbrush?.owner || null,
    brushUser: demonstration?.objectRelationships?.hairbrush?.usedBy || null,
    brushTarget: demonstration?.objectRelationships?.hairbrush?.target || null,
    narratorIdentity: demonstration?.narration?.narrator || null,
    narrationText: demonstration?.narration?.text || null,
    narrationLanguage: demonstration?.narration?.language || null,
    narrationSource: demonstration?.narration?.source || null,
    narrationDelivery: demonstration?.narration?.delivery
      ? { ...demonstration.narration.delivery }
      : null,
    activeInstructionalObjects: Array.isArray(demonstration?.activeInstructionalObjects)
      ? [...demonstration.activeInstructionalObjects]
      : [],
    attentionTarget: demonstration?.attentionTarget || sceneRequest.direction?.attention?.target || null,
    compositionTarget: demonstration?.compositionTarget || sceneRequest.direction?.composition?.primaryFocus || null,
    implementationVersion: referencePackage.identityFidelityImplementationVersion ||
      referencePackage.implementationVersion || null,
    learnerContinuityImplementationVersion: learnerIdentity?.implementationVersion || null,
    providerRoleEnforcement: referencePackage.providerRoleEnforcement || "prompt_only",
    yimmaIdentityArchitecture: referencePackage.identityArchitecture || null,
    identitySheetAssetId: referencePackage.identitySheet?.assetId || canonicalReference?.assetId || null,
    identitySheetSha256: referencePackage.identitySheet?.sha256 || canonicalReference?.sha256 || null,
    identitySheetSourceIds: Array.isArray(referencePackage.identitySheet?.sourceAssetIds)
      ? [...referencePackage.identitySheet.sourceAssetIds]
      : [],
    identitySheetSourceSha256s: Array.isArray(referencePackage.identitySheet?.sourceAssetSha256s)
      ? [...referencePackage.identitySheet.sourceAssetSha256s]
      : [],
    yimmaCanonicalId: canonicalReference?.assetId || null,
    yimmaCanonicalSha256: canonicalReference?.sha256 || null,
    actionGuideCandidateId: referencePackage.actionGuideEligibility?.candidateAssetId || null,
    actionGuideEligibility: referencePackage.actionGuideEligibility?.status || "absent",
    actionGuideRejectionReason: referencePackage.actionGuideEligibility?.status === "rejected"
      ? referencePackage.actionGuideEligibility.reason
      : null,
    actionGuideEligibilityReason: referencePackage.actionGuideEligibility?.reason || null,
    referenceIds: references.map((entry) => entry.assetId),
    referenceRoles: references.map((entry) => entry.role),
    yimmaReferenceIds: references
      .filter((entry) => entry.role !== "LEARNER_CANONICAL_IDENTITY")
      .map((entry) => entry.assetId),
    yimmaReferenceRoles: references
      .filter((entry) => entry.role !== "LEARNER_CANONICAL_IDENTITY")
      .map((entry) => entry.role),
    learnerReferenceId: learnerReference?.assetId || null,
    learnerReferenceRole: learnerReference?.role || null,
    learnerContinuityId: learnerIdentity?.learnerContinuityId || null,
    learnerCanonicalAssetId: learnerIdentity?.canonicalLearnerAssetId || null,
    learnerCanonicalSha256: learnerIdentity?.canonicalLearnerSha256 || null,
    appearanceFingerprint: learnerIdentity?.appearanceFingerprint || null,
    clothingContinuityId: learnerIdentity?.clothingContinuityId || null,
    learnerIdentityContractVersion: learnerIdentity?.contractVersion || null,
    providerProfileId: executedExecution.providerExecutionPlan?.selectedProviderProfileId || null,
    referenceImageCount: executedExecution.requestPayload.referenceImages?.length || 0,
    effectivePrompt: executedExecution.requestPayload.prompt || null,
    inputFidelity: executedExecution.requestPayload.input_fidelity || null,
  };
}

function normalizeOpenAiResponse({
  providerExecutionPlan,
  renderRequest,
  adapter,
  executedExecution,
}) {
  const executionMode = executedExecution.requestMode === "scene_image"
    ? "openai_scene_image_v1"
    : "openai_image_v1";
  const containsMascotReference = executedExecution.requestMode === "scene_image";
  const firstImage = getFirstImagePayload(executedExecution.responseBody);
  const base64Image = firstImage.b64_json || firstImage.base64 || null;

  if (!base64Image) {
    throw new Error("OpenAI response did not include base64 image data.");
  }
  const normalizedImage = normalizeProviderImageData(base64Image);

  console.log("[ProviderExecutionResult] providerMetadata.executionMode:", executionMode);
  console.log(
    "[ProviderExecutionResult] mediaOutputs[0].kind:",
    containsMascotReference ? "scene_image" : "environment_image"
  );
  console.log(
    "[ProviderExecutionResult] mediaOutputs[0].containsMascotReference:",
    containsMascotReference
  );

  return createProviderExecutionResult({
    providerExecutionPlan,
    renderRequest,
    adapter,
    status: PROVIDER_EXECUTION_RESULT_STATUS.EXECUTED,
    startedAt: executedExecution.startedAt,
    completedAt: executedExecution.completedAt,
    mediaOutputs: [
      {
        mediaType: renderRequest.mediaType,
        uri: null,
        mock: false,
        description: containsMascotReference
          ? "OpenAI generated educational scene image with Yimma mascot reference."
          : "OpenAI generated environment image.",
        imageData: normalizedImage.imageData,
        encoding: normalizedImage.encoding,
        format: "png",
        width: 1024,
        height: 1024,
        sha256: normalizedImage.sha256,
        byteLength: normalizedImage.byteLength,
        kind: containsMascotReference ? "scene_image" : "environment_image",
        containsMascotReference,
      },
    ],
    normalizedAssets: [
      {
        assetId: `${providerExecutionPlan.providerExecutionPlanId}_openai_asset_1`,
        mediaType: renderRequest.mediaType,
        uri: null,
        mock: false,
        description: containsMascotReference
          ? "OpenAI generated base64 scene image with Yimma reference."
          : "OpenAI generated base64 environment image.",
      },
    ],
    qualitySignals: {
      validationMode: "provider_response",
      contractSafe: true,
    },
    providerMetadata: {
      adapterId: adapter.adapterId,
      modelId: executedExecution.requestPayload.model,
      latencyMs: executedExecution.latencyMs,
      executionMode,
      responseFormat: "hex_png",
      usedReferenceImage: containsMascotReference,
      referenceImageType: containsMascotReference ? executedExecution.requestPayload.referenceImageType : null,
      primaryReferencePath: containsMascotReference ? executedExecution.requestPayload.primaryReferencePath || null : null,
      primaryReferenceId: containsMascotReference ? executedExecution.requestPayload.primaryReferenceId || null : null,
      referenceImageCount: containsMascotReference
        ? Array.isArray(executedExecution.requestPayload.referenceImages)
          ? executedExecution.requestPayload.referenceImages.length
          : 0
        : 0,
      scenePreparation: containsMascotReference ? buildSafeScenePreparation(executedExecution) : null,
      implementationVersion: containsMascotReference
        ? executedExecution.reference?.identityFidelityImplementationVersion ||
          executedExecution.reference?.implementationVersion || null
        : null,
      identityFidelityImplementationVersion: containsMascotReference
        ? executedExecution.reference?.identityFidelityImplementationVersion ||
          executedExecution.reference?.implementationVersion || null
        : null,
      learnerContinuityImplementationVersion:
        renderRequest.learnerVisualIdentity?.implementationVersion || null,
      providerRoleEnforcement: containsMascotReference
        ? executedExecution.reference?.providerRoleEnforcement || "prompt_only"
        : null,
      yimmaIdentityArchitecture: containsMascotReference
        ? executedExecution.reference?.identityArchitecture || null
        : null,
      identitySheetAssetId: containsMascotReference
        ? executedExecution.reference?.identitySheet?.assetId || null
        : null,
      identitySheetSha256: containsMascotReference
        ? executedExecution.reference?.identitySheet?.sha256 || null
        : null,
      characterLibrary:
        executedExecution.providerExecutionPlan &&
        executedExecution.providerExecutionPlan.characterAssetDiagnostics
          ? executedExecution.providerExecutionPlan.characterAssetDiagnostics
          : null,
    },
    errors: [],
    warnings: [],
    provenance: {
      mock: false,
      sourcePlanId: providerExecutionPlan.providerExecutionPlanId,
      sourceRequestId: renderRequest.renderRequestId,
      provider: "openai",
    },
    explanation: {
      summary: containsMascotReference
        ? "OpenAI Images edit API generated a Yimma teaching scene from a provider-neutral render request and canonical mascot reference."
        : "OpenAI Images API generated a provider execution result from a provider-neutral render request.",
      executionMode,
    },
  });
}

function normalizeOpenAiMultiSceneResponse({
  providerExecutionPlan,
  renderRequest,
  adapter,
  executedExecution,
}) {
  const normalizedScenes = executedExecution.sceneExecutions.map((sceneExecution) =>
    normalizeOpenAiResponse({
      providerExecutionPlan,
      renderRequest: sceneExecution.renderRequest,
      adapter,
      executedExecution: sceneExecution,
    })
  );
  const firstResult = normalizedScenes[0];
  const executionMode = firstResult.providerMetadata.executionMode;

  return createProviderExecutionResult({
    providerExecutionPlan,
    renderRequest,
    adapter,
    status: PROVIDER_EXECUTION_RESULT_STATUS.EXECUTED,
    startedAt: executedExecution.startedAt,
    completedAt: executedExecution.completedAt,
    mediaOutputs: normalizedScenes.flatMap((result, index) =>
      result.mediaOutputs.map((output) => ({
        ...output,
        sceneId: executedExecution.sceneExecutions[index].sceneId,
        sceneOrder: executedExecution.sceneExecutions[index].sceneOrder,
      }))
    ),
    normalizedAssets: normalizedScenes.flatMap((result, index) =>
      result.normalizedAssets.map((asset) => ({
        ...asset,
        assetId: `${providerExecutionPlan.providerExecutionPlanId}_openai_scene_${
          executedExecution.sceneExecutions[index].sceneOrder
        }`,
        sceneId: executedExecution.sceneExecutions[index].sceneId,
        sceneOrder: executedExecution.sceneExecutions[index].sceneOrder,
      }))
    ),
    qualitySignals: {
      validationMode: "provider_response",
      contractSafe: true,
      sceneCount: normalizedScenes.length,
      allScenesExecuted: normalizedScenes.length === renderRequest.sceneRequests.length,
    },
    providerMetadata: {
      ...firstResult.providerMetadata,
      sceneCount: normalizedScenes.length,
      scenePreparations: executedExecution.sceneExecutions.map((sceneExecution) => ({
        ...buildSafeScenePreparation(sceneExecution),
        requestedSemantics: sceneExecution.reference?.requestedSemantics || null,
      })),
    },
    errors: [],
    warnings: [],
    provenance: {
      mock: false,
      sourcePlanId: providerExecutionPlan.providerExecutionPlanId,
      sourceRequestId: renderRequest.renderRequestId,
      provider: "openai",
      sceneCount: normalizedScenes.length,
    },
    explanation: {
      summary: "OpenAI generated one independently conditioned output for every scene in the RenderRequest.",
      executionMode,
      preparationMode: "scene_fan_out",
    },
  });
}

module.exports = {
  normalizeProviderImageData,
  buildSafeScenePreparation,
  normalizeOpenAiResponse,
  normalizeOpenAiMultiSceneResponse,
};
