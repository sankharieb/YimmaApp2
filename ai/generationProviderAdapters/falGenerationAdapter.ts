import type {
  GenerationProviderAdapter,
  GenerationProviderPayloadEnvelope,
  GenerationRequest,
} from "../../types/generation-service";

function buildFalPayload(request: GenerationRequest): GenerationProviderPayloadEnvelope {
  return {
    provider: "fal",
    requestId: request.id,
    sourceJobId: request.sourceJobId,
    missionId: request.missionId,
    sceneAssetId: request.sceneAssetId,
    sceneNumber: request.sceneNumber,
    title: request.title,
    targetFilename: request.targetFilename,
    targetFolder: request.targetFolder,
    payload: {
      modelTarget: "fal_image_generation_future",
      prompt: request.visualPrompt,
      output: {
        filename: request.targetFilename,
        folder: request.targetFolder,
        fullPath: request.targetFullPath,
      },
      educationalContext: {
        autismFriendlyTeachingPurpose: request.autismFriendlyTeachingPurpose,
        requiredVisualAction: request.requiredVisualAction,
      },
      constraints: {
        mascotConsistencyRules: request.mascotConsistencyRules,
        qualityChecklist: request.qualityChecklist,
      },
      sceneMetadata: {
        sceneNumber: request.sceneNumber,
        title: request.title,
      },
    },
  };
}

export const falGenerationAdapter: GenerationProviderAdapter = {
  provider: "fal",
  buildPayload: buildFalPayload,
};
