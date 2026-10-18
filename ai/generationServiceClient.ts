import AsyncStorage from "@react-native-async-storage/async-storage";

import { executeOpenAiImageGeneration } from "./generationExecution/openaiImageExecutionClient";
import { writeGeneratedSceneAsset } from "./generationExecution/generationAssetWriter";
import type {
  GenerationAssetResult,
  GenerationExecutionResult,
  GenerationJobRecord,
  GenerationJobSubmission,
  GenerationRequest,
  GenerationServiceClient,
} from "../types/generation-service";

type MockPhase = "submitted" | "processing" | "generated";

type LocalGenerationState = {
  request: GenerationRequest;
  status: GenerationJobRecord;
  resultAsset: GenerationAssetResult | null;
  phase: MockPhase;
  submission: GenerationJobSubmission;
};

const SCENE_01_ASSET_URI = "local://lesson-scenes/brush-hair/scene-01-walk-to-mirror.png";
const GENERATION_SERVICE_STATE_KEY = "yimma.generationServiceState.v1";
const localState = new Map<string, LocalGenerationState>();
let hasHydratedState = false;

function uid(prefix: string) {
  return `${prefix}_${Math.random().toString(36).slice(2, 8)}${Date.now().toString(36)}`;
}

function nowIso() {
  return new Date().toISOString();
}

async function hydrateLocalState() {
  if (hasHydratedState) return;
  hasHydratedState = true;

  try {
    const raw = await AsyncStorage.getItem(GENERATION_SERVICE_STATE_KEY);
    if (!raw) return;

    const parsed = JSON.parse(raw);
    const entries = Array.isArray(parsed?.entries) ? parsed.entries : [];

    entries.forEach((entry) => {
      if (!entry || typeof entry !== "object") return;
      const key = typeof entry.key === "string" ? entry.key : "";
      const value = entry.value as LocalGenerationState | undefined;
      if (!key || !value?.request || !value?.status || !value?.submission) return;
      localState.set(key, value);
    });
  } catch {
    localState.clear();
  }
}

async function persistLocalState() {
  try {
    await AsyncStorage.setItem(
      GENERATION_SERVICE_STATE_KEY,
      JSON.stringify({
        version: 1,
        entries: Array.from(localState.entries()).map(([key, value]) => ({
          key,
          value,
        })),
      })
    );
  } catch {
    // Keep generation flow running even if persistence fails.
  }
}

function buildMockAssetResult(
  submission: GenerationJobSubmission
): GenerationAssetResult {
  const generatedAt = nowIso();
  const attached = submission.sceneNumber === 1;

  return {
    assetId: uid(`generated_asset_${submission.sceneNumber}`),
    assetUri: attached
      ? SCENE_01_ASSET_URI
      : `mock://generated-assets/${submission.targetFilename}`,
    targetFilename: submission.targetFilename,
    targetFolder: submission.targetFolder,
    targetFullPath: submission.targetFullPath,
    status: attached ? "attached" : "placeholder",
    previewLabel: attached
      ? "Attached local full-scene image"
      : "Placeholder generated asset metadata",
    qualityNotes: attached
      ? ["Uses the existing local full-scene Scene 1 image as a mock generated success."]
      : [
          "Mock generation request completed with placeholder metadata only.",
          "No provider-specific generation has been connected yet.",
        ],
    generatedAt,
  };
}

async function buildGeneratedAssetResult(
  submission: GenerationJobSubmission,
  request: GenerationRequest
): Promise<GenerationAssetResult> {
  console.log("[generationServiceClient] buildGeneratedAssetResult.start", {
    sourceJobId: request.sourceJobId,
    sceneNumber: submission.sceneNumber,
    provider: submission.provider,
    targetFilename: submission.targetFilename,
  });

  if (submission.provider === "openai") {
    const executionResult: GenerationExecutionResult =
      await executeOpenAiImageGeneration(request);
    const assetResult = await writeGeneratedSceneAsset(request, executionResult);
    console.log("[generationServiceClient] buildGeneratedAssetResult.success", {
      sourceJobId: request.sourceJobId,
      sceneNumber: submission.sceneNumber,
      assetUri: assetResult.assetUri,
      status: assetResult.status,
    });
    return assetResult;
  }

  const mockResult = buildMockAssetResult(submission);
  console.log("[generationServiceClient] buildGeneratedAssetResult.success", {
    sourceJobId: request.sourceJobId,
    sceneNumber: submission.sceneNumber,
    assetUri: mockResult.assetUri,
    status: mockResult.status,
    mode: "mock",
  });
  return mockResult;
}

const localGenerationServiceClient: GenerationServiceClient = {
  async submitGenerationJob(submission) {
    await hydrateLocalState();

    const timestamp = nowIso();
    const request: GenerationRequest = {
      id: uid(`generation_request_${submission.sceneNumber}`),
      sourceJobId: submission.jobId,
      missionId: submission.missionId,
      sceneAssetId: submission.sceneAssetId,
      sceneNumber: submission.sceneNumber,
      title: submission.title,
      prompt: submission.visualPrompt,
      visualPrompt: submission.visualPrompt,
      identityLockVersion: submission.identityLockVersion,
      approvedMascotReferenceUri: submission.approvedMascotReferenceUri,
      approvedMascotReferenceAssetPath: submission.approvedMascotReferenceAssetPath,
      mascotReferenceRequired: submission.mascotReferenceRequired,
      mascotLockStrength: submission.mascotLockStrength,
      mascotIdentityDescription: submission.mascotIdentityDescription,
      canGeneratePremiumImage: submission.canGeneratePremiumImage,
      requiresMascotReference: submission.requiresMascotReference,
      generationPriority: submission.generationPriority,
      fallbackAllowed: submission.fallbackAllowed,
      provider: submission.provider,
      targetFolder: submission.targetFolder,
      targetFilename: submission.targetFilename,
      targetFullPath: submission.targetFullPath,
      qualityChecklist: submission.qualityChecklist,
      mascotConsistencyRules: submission.mascotConsistencyRules,
      autismFriendlyTeachingPurpose: submission.autismFriendlyTeachingPurpose,
      requiredVisualAction: submission.requiredVisualAction,
      qualityConfig: submission.qualityConfig,
      submittedAt: timestamp,
      updatedAt: timestamp,
    };

    const status: GenerationJobRecord = {
      id: uid(`generation_status_${submission.sceneNumber}`),
      requestId: request.id,
      sourceJobId: submission.jobId,
      missionId: submission.missionId,
      sceneAssetId: submission.sceneAssetId,
      sceneNumber: submission.sceneNumber,
      title: submission.title,
      status: "submitted",
      provider: submission.provider,
      submittedAt: timestamp,
      updatedAt: timestamp,
    };

    localState.set(submission.jobId, {
      request,
      status,
      resultAsset: null,
      phase: "submitted",
      submission,
    });
    await persistLocalState();

    return request;
  },

  async getGenerationJobStatus(sourceJobId) {
    console.log("[generationServiceClient] getGenerationJobStatus.entry", {
      sourceJobId,
    });
    await hydrateLocalState();
    const state = localState.get(sourceJobId);
    console.log("[generationServiceClient] getGenerationJobStatus.stateLookup", {
      sourceJobId,
      stateFound: Boolean(state),
    });
    if (!state) return null;

    const timestamp = nowIso();
    console.log("[generationServiceClient] getGenerationJobStatus.phase", {
      sourceJobId,
      phase: state.phase,
      status: state.status.status,
    });

    if (state.phase === "submitted") {
      console.log("[generationServiceClient] getGenerationJobStatus.transition", {
        sourceJobId,
        from: "submitted",
        to: "processing",
      });
      state.phase = "processing";
      state.status = {
        ...state.status,
        status: "processing",
        startedAt: state.status.startedAt || timestamp,
        updatedAt: timestamp,
      };
      localState.set(sourceJobId, state);
      await persistLocalState();
      return state.status;
    }

    if (state.phase === "processing") {
      console.log("[generationServiceClient] getGenerationJobStatus.transition", {
        sourceJobId,
        from: "processing",
        to: "generation_execution",
      });
      try {
        state.phase = "generated";
        state.resultAsset = await buildGeneratedAssetResult(state.submission, state.request);
        state.status = {
          ...state.status,
          status: "generated",
          completedAt: timestamp,
          updatedAt: timestamp,
        };
        console.log("[generationServiceClient] getGenerationJobStatus.generated", {
          sourceJobId,
          assetUri: state.resultAsset?.assetUri || null,
          assetStatus: state.resultAsset?.status || null,
        });
      } catch (error) {
        console.log("[generationServiceClient] getGenerationJobStatus.executionFailure", {
          sourceJobId,
          message: error instanceof Error ? error.message : "Unknown generation error",
        });
        state.status = {
          ...state.status,
          status: "failed",
          completedAt: timestamp,
          updatedAt: timestamp,
          errorMessage: error instanceof Error ? error.message : "Unknown generation error",
        };
      }

      localState.set(sourceJobId, state);
      await persistLocalState();
      return state.status;
    }

    return state.status;
  },

  async getGenerationAssetResult(sourceJobId) {
    await hydrateLocalState();
    const state = localState.get(sourceJobId);
    return state?.resultAsset ?? null;
  },
};

export async function submitGenerationJob(submission: GenerationJobSubmission) {
  return localGenerationServiceClient.submitGenerationJob(submission);
}

export async function getGenerationJobStatus(sourceJobId: string) {
  return localGenerationServiceClient.getGenerationJobStatus(sourceJobId);
}

export async function getGenerationAssetResult(sourceJobId: string) {
  return localGenerationServiceClient.getGenerationAssetResult(sourceJobId);
}

export { localGenerationServiceClient };
