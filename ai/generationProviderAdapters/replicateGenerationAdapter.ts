import type {
  GenerationProviderAdapter,
  GenerationProviderPayloadEnvelope,
  GenerationRequest,
} from "../../types/generation-service";

function buildReplicatePayload(request: GenerationRequest): GenerationProviderPayloadEnvelope {
  return {
    provider: "replicate",
    requestId: request.id,
    sourceJobId: request.sourceJobId,
    missionId: request.missionId,
    sceneAssetId: request.sceneAssetId,
    sceneNumber: request.sceneNumber,
    title: request.title,
    targetFilename: request.targetFilename,
    targetFolder: request.targetFolder,
    payload: {
      modelTarget: "replicate_image_generation_future",
      input: {
        prompt: request.visualPrompt,
      },
      output: {
        filename: request.targetFilename,
        folder: request.targetFolder,
        fullPath: request.targetFullPath,
      },
      educationalContext: {
        sceneNumber: request.sceneNumber,
        teachingPurpose: request.autismFriendlyTeachingPurpose,
        requiredVisualAction: request.requiredVisualAction,
      },
      mascotConsistencyRules: request.mascotConsistencyRules,
      qualityChecklist: request.qualityChecklist,
    },
  };
}

export const replicateGenerationAdapter: GenerationProviderAdapter = {
  provider: "replicate",
  buildPayload: buildReplicatePayload,
};
