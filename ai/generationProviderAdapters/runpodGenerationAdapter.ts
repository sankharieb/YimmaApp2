import type {
  GenerationProviderAdapter,
  GenerationProviderPayloadEnvelope,
  GenerationRequest,
} from "../../types/generation-service";

function buildRunpodPayload(request: GenerationRequest): GenerationProviderPayloadEnvelope {
  return {
    provider: "runpod",
    requestId: request.id,
    sourceJobId: request.sourceJobId,
    missionId: request.missionId,
    sceneAssetId: request.sceneAssetId,
    sceneNumber: request.sceneNumber,
    title: request.title,
    targetFilename: request.targetFilename,
    targetFolder: request.targetFolder,
    payload: {
      workerTarget: "runpod_serverless_image_generation_future",
      request: {
        prompt: request.visualPrompt,
        sceneNumber: request.sceneNumber,
        title: request.title,
      },
      output: {
        targetFilename: request.targetFilename,
        targetFolder: request.targetFolder,
        targetFullPath: request.targetFullPath,
      },
      educationalContext: {
        mascotConsistencyRules: request.mascotConsistencyRules,
        autismFriendlyTeachingPurpose: request.autismFriendlyTeachingPurpose,
        requiredVisualAction: request.requiredVisualAction,
        qualityChecklist: request.qualityChecklist,
      },
    },
  };
}

export const runpodGenerationAdapter: GenerationProviderAdapter = {
  provider: "runpod",
  buildPayload: buildRunpodPayload,
};
