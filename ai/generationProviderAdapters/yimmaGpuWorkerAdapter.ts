import type {
  GenerationProviderAdapter,
  GenerationProviderPayloadEnvelope,
  GenerationRequest,
} from "../../types/generation-service";

function buildYimmaGpuWorkerPayload(
  request: GenerationRequest
): GenerationProviderPayloadEnvelope {
  return {
    provider: "yimma_gpu_worker",
    requestId: request.id,
    sourceJobId: request.sourceJobId,
    missionId: request.missionId,
    sceneAssetId: request.sceneAssetId,
    sceneNumber: request.sceneNumber,
    title: request.title,
    targetFilename: request.targetFilename,
    targetFolder: request.targetFolder,
    payload: {
      workerVersion: "v1",
      generationIntent: "lesson_scene_image",
      scene: {
        number: request.sceneNumber,
        title: request.title,
        visualPrompt: request.visualPrompt,
        requiredVisualAction: request.requiredVisualAction,
        autismFriendlyTeachingPurpose: request.autismFriendlyTeachingPurpose,
      },
      assetOutput: {
        filename: request.targetFilename,
        folder: request.targetFolder,
        fullPath: request.targetFullPath,
      },
      qualityControls: {
        mascotConsistencyRules: request.mascotConsistencyRules,
        qualityChecklist: request.qualityChecklist,
      },
      orchestrationMetadata: {
        requestId: request.id,
        sourceJobId: request.sourceJobId,
        missionId: request.missionId,
        sceneAssetId: request.sceneAssetId,
      },
    },
  };
}

export const yimmaGpuWorkerAdapter: GenerationProviderAdapter = {
  provider: "yimma_gpu_worker",
  buildPayload: buildYimmaGpuWorkerPayload,
};
