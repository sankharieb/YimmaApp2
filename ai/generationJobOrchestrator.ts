import {
  getGenerationAssetResult,
  getGenerationJobStatus,
  submitGenerationJob,
} from "./generationServiceClient";
import { buildSceneGenerationJobs } from "./sceneGenerationQueue";
import {
  loadSceneGenerationJobs,
  updateSceneGenerationJob,
  upsertSceneGenerationJobs,
} from "../data/sceneGenerationJobLibrary";
import type { LessonSceneAssetBundle } from "../types/lesson-scene-asset";
import type {
  GenerationJobSubmission,
  GenerationJobRecord,
  GenerationQualityConfig,
  GenerationRequest,
} from "../types/generation-service";
import type { SceneGenerationJob } from "../types/scene-generation-job";

const SCENE_2_PREMIUM_QUALITY_CONFIG: GenerationQualityConfig = {
  profileId: "scene2_premium_full_scene_v1",
  targetResolution: "1536x1024",
  qualityTier: "premium",
  styleTarget:
    "premium_3d_animated_film_frame with integrated scene composition and no flashcard layout",
  integratedSceneOnly: true,
  forbidElements: [
    "floating cards",
    "stickers",
    "pasted mascot cutouts",
    "object labels",
    "white overlays",
    "ui panels",
    "split-screen compositions",
    "infographic layouts",
  ],
  futureProviderCandidates: ["replicate", "fal", "runpod", "yimma_gpu_worker"],
};

function toSubmission(job: SceneGenerationJob): GenerationJobSubmission {
  const shouldUseOpenAiProvider =
    job.canGeneratePremiumImage !== false && job.requiresMascotReference !== false;

  return {
    jobId: job.id,
    missionId: job.missionId,
    sceneAssetId: job.sceneAssetId,
    sceneNumber: job.sceneNumber,
    title: job.title,
    visualPrompt: job.visualPrompt,
    identityLockVersion: job.identityLockVersion,
    approvedMascotReferenceUri: job.approvedMascotReferenceUri,
    approvedMascotReferenceAssetPath: job.approvedMascotReferenceAssetPath,
    mascotReferenceRequired: job.mascotReferenceRequired,
    mascotLockStrength: job.mascotLockStrength,
    mascotIdentityDescription: job.mascotIdentityDescription,
    canGeneratePremiumImage: job.canGeneratePremiumImage,
    requiresMascotReference: job.requiresMascotReference,
    generationPriority: job.generationPriority,
    fallbackAllowed: job.fallbackAllowed,
    targetFolder: job.targetFolder,
    targetFilename: job.targetFilename,
    targetFullPath: job.targetFullPath,
    provider: shouldUseOpenAiProvider
      ? "openai"
      : job.provider === "internal"
        ? "yimma_gpu_worker"
        : "manual",
    qualityChecklist: job.qualityChecklist,
    mascotConsistencyRules: job.mascotConsistencyRules,
    autismFriendlyTeachingPurpose: job.autismFriendlyTeachingPurpose,
    requiredVisualAction: job.requiredVisualAction,
    qualityConfig: job.sceneNumber === 2 ? SCENE_2_PREMIUM_QUALITY_CONFIG : undefined,
  };
}

function applyRecordToJob(
  job: SceneGenerationJob,
  record: GenerationJobRecord,
  resultAsset?: SceneGenerationJob["resultAsset"]
): SceneGenerationJob {
  return {
    ...job,
    serviceJobId: record.requestId,
    status: record.status,
    submittedAt: record.submittedAt,
    startedAt: record.startedAt,
    completedAt: record.completedAt,
    updatedAt: record.updatedAt,
    errorMessage: record.errorMessage,
    resultAsset: resultAsset
      ? {
          ...resultAsset,
          targetFilename: job.targetFilename,
          targetFolder: job.targetFolder,
          targetFullPath: job.targetFullPath,
        }
      : job.resultAsset,
    assetAttached:
      resultAsset?.status === "attached" || job.assetAttached || false,
  };
}

function requestToInitialStatus(
  job: SceneGenerationJob,
  request: GenerationRequest
): SceneGenerationJob {
  return {
    ...job,
    serviceJobId: request.id,
    status: "submitted",
    submittedAt: request.submittedAt,
    updatedAt: request.updatedAt,
  };
}

function delay(ms: number) {
  return new Promise((resolve) => {
    setTimeout(resolve, ms);
  });
}

function hasAttachedRuntimeAsset(job: SceneGenerationJob | null | undefined) {
  return Boolean(
    job &&
      (job.status === "generated" || job.status === "approved") &&
      job.resultAsset?.status === "attached" &&
      job.resultAsset?.assetUri
  );
}

export function findLatestSceneGenerationJob(
  jobs: SceneGenerationJob[],
  sceneNumber: number
): SceneGenerationJob | null {
  return (
    jobs
      .filter((job) => job.sceneNumber === sceneNumber)
      .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))[0] || null
  );
}

export async function seedSceneGenerationJobs(
  sceneAssetBundle: LessonSceneAssetBundle
): Promise<SceneGenerationJob[]> {
  const nextJobs = buildSceneGenerationJobs(sceneAssetBundle);
  return upsertSceneGenerationJobs(nextJobs);
}

export async function submitGenerationJobRecord(
  job: SceneGenerationJob
): Promise<SceneGenerationJob[]> {
  if (job.status !== "queued") {
    return loadSceneGenerationJobs();
  }

  const request = await submitGenerationJob(toSubmission(job));
  return upsertSceneGenerationJobs([requestToInitialStatus(job, request)]);
}

export async function waitForSceneGenerationResult(
  sceneNumber: number,
  options?: {
    maxAttempts?: number;
    pollIntervalMs?: number;
  }
): Promise<{
  jobs: SceneGenerationJob[];
  targetJob: SceneGenerationJob | null;
}> {
  const maxAttempts = options?.maxAttempts ?? 8;
  const pollIntervalMs = options?.pollIntervalMs ?? 1500;

  let jobs = await loadSceneGenerationJobs();
  let targetJob = findLatestSceneGenerationJob(jobs, sceneNumber);

  if (hasAttachedRuntimeAsset(targetJob) || targetJob?.status === "failed") {
    return { jobs, targetJob };
  }

  for (let attempt = 0; attempt < maxAttempts; attempt += 1) {
    jobs = await pollGenerationJobs();
    targetJob = findLatestSceneGenerationJob(jobs, sceneNumber);

    if (hasAttachedRuntimeAsset(targetJob) || targetJob?.status === "failed") {
      return { jobs, targetJob };
    }

    if (attempt < maxAttempts - 1) {
      await delay(pollIntervalMs);
    }
  }

  return {
    jobs,
    targetJob: findLatestSceneGenerationJob(jobs, sceneNumber),
  };
}

export async function submitQueuedGenerationJobs(): Promise<SceneGenerationJob[]> {
  const jobs = await loadSceneGenerationJobs();
  const queuedJobs = jobs.filter((job) => job.status === "queued");

  const updates = await Promise.all(
    queuedJobs.map(async (job) => {
      const request = await submitGenerationJob(toSubmission(job));
      return requestToInitialStatus(job, request);
    })
  );

  if (!updates.length) return jobs;
  return upsertSceneGenerationJobs(updates);
}

export async function pollGenerationJobs(): Promise<SceneGenerationJob[]> {
  const jobs = await loadSceneGenerationJobs();
  const activeJobs = jobs.filter(
    (job) => job.status === "submitted" || job.status === "processing"
  );

  const nextJobs = await Promise.all(
    activeJobs.map(async (job) => {
      const record = await getGenerationJobStatus(job.id);
      if (!record) return job;
      const resultAsset =
        record.status === "generated" || record.status === "approved"
          ? await getGenerationAssetResult(job.id)
          : undefined;
      return applyRecordToJob(job, record, resultAsset || undefined);
    })
  );

  if (!nextJobs.length) return jobs;
  return upsertSceneGenerationJobs(nextJobs);
}

export async function markGenerationJobApproved(
  job: SceneGenerationJob
): Promise<SceneGenerationJob[]> {
  const canApprove =
    job.status === "generated" &&
    job.resultAsset?.status === "attached" &&
    Boolean(job.resultAsset?.assetUri) &&
    Boolean(job.assetAttached);

  if (!canApprove) {
    return loadSceneGenerationJobs();
  }

  return updateSceneGenerationJob({
    ...job,
    status: "approved",
    assetAttached: job.resultAsset?.status === "attached" || job.assetAttached || false,
    updatedAt: new Date().toISOString(),
  });
}

export async function markGenerationJobFailed(
  job: SceneGenerationJob
): Promise<SceneGenerationJob[]> {
  return updateSceneGenerationJob({
    ...job,
    status: "failed",
    updatedAt: new Date().toISOString(),
  });
}
