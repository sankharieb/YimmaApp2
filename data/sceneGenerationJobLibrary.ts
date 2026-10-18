import AsyncStorage from "@react-native-async-storage/async-storage";

import type {
  SceneGenerationJob,
  SceneGenerationJobProvider,
  SceneGenerationJobStatus,
} from "../types/scene-generation-job";

export const SCENE_GENERATION_JOB_LIBRARY_KEY = "yimma.sceneGenerationJobLibrary.v1";

type SceneGenerationJobLibraryStore = {
  version: number;
  jobs: SceneGenerationJob[];
};

function sanitizeString(value: unknown) {
  return String(value ?? "").trim();
}

function sanitizeStringList(value: unknown) {
  if (!Array.isArray(value)) return [];
  return value.map((item) => sanitizeString(item)).filter(Boolean);
}

function sanitizeStatus(value: unknown): SceneGenerationJobStatus {
  if (
    value === "submitted" ||
    value === "processing" ||
    value === "generated" ||
    value === "approved" ||
    value === "failed"
  ) {
    return value;
  }

  return "queued";
}

function sanitizeProvider(value: unknown): SceneGenerationJobProvider {
  if (value === "leonardo" || value === "internal") return value;
  return "manual";
}

function sanitizeResultAsset(raw: any, job: Pick<SceneGenerationJob, "targetFilename" | "targetFolder" | "targetFullPath">) {
  if (!raw || typeof raw !== "object") return undefined;

  const assetId = sanitizeString(raw.assetId);
  const assetUri = sanitizeString(raw.assetUri);
  if (!assetId || !assetUri) return undefined;

  return {
    generationId: sanitizeString(raw.generationId) || undefined,
    provenance:
      raw.provenance && typeof raw.provenance === "object"
        ? {
            generationId: sanitizeString(raw.provenance.generationId),
            stage_1_requestReceived:
              sanitizeString(raw.provenance.stage_1_requestReceived) || null,
            stage_2_environmentGenerated:
              sanitizeString(raw.provenance.stage_2_environmentGenerated) || null,
            stage_3_compositorCalled:
              sanitizeString(raw.provenance.stage_3_compositorCalled) || null,
            stage_4_compositorFinished:
              sanitizeString(raw.provenance.stage_4_compositorFinished) || null,
            stage_5_imageStamped:
              sanitizeString(raw.provenance.stage_5_imageStamped) || null,
            stage_6_savedToFile:
              sanitizeString(raw.provenance.stage_6_savedToFile) || null,
            stage_7_responseReturned:
              sanitizeString(raw.provenance.stage_7_responseReturned) || null,
            savedFilePath: sanitizeString(raw.provenance.savedFilePath) || null,
            returnedImageBase64Length: Number.isFinite(Number(raw.provenance.returnedImageBase64Length))
              ? Number(raw.provenance.returnedImageBase64Length)
              : null,
            returnedImageUri: sanitizeString(raw.provenance.returnedImageUri) || null,
          }
        : undefined,
    assetId,
    assetUri,
    targetFilename: sanitizeString(raw.targetFilename) || job.targetFilename,
    targetFolder: sanitizeString(raw.targetFolder) || job.targetFolder,
    targetFullPath: sanitizeString(raw.targetFullPath) || job.targetFullPath,
    status: raw.status === "attached" ? ("attached" as const) : ("placeholder" as const),
    previewLabel: sanitizeString(raw.previewLabel),
    qualityNotes: sanitizeStringList(raw.qualityNotes),
    renderingStrategy: sanitizeString(raw.renderingStrategy) || undefined,
    generationMode: sanitizeString(raw.generationMode) || undefined,
    compositorVersion: sanitizeString(raw.compositorVersion) || undefined,
    mascotReferenceApplied:
      typeof raw.mascotReferenceApplied === "boolean" ? raw.mascotReferenceApplied : undefined,
    mascotIdentityPreserved:
      typeof raw.mascotIdentityPreserved === "boolean" ? raw.mascotIdentityPreserved : undefined,
    mascotReferenceFailureReason:
      sanitizeString(raw.mascotReferenceFailureReason) || undefined,
    characterIdentityScore:
      Number.isFinite(Number(raw.characterIdentityScore))
        ? Math.max(0, Math.min(100, Number(raw.characterIdentityScore)))
        : undefined,
    sceneIntegrationScore:
      Number.isFinite(Number(raw.sceneIntegrationScore))
        ? Math.max(0, Math.min(100, Number(raw.sceneIntegrationScore)))
        : undefined,
    sceneIntegrationStatus:
      raw.sceneIntegrationStatus === "improved" ||
      raw.sceneIntegrationStatus === "needs_improvement"
        ? raw.sceneIntegrationStatus
        : undefined,
    sceneIntegrationFlags: sanitizeStringList(raw.sceneIntegrationFlags),
    referenceThumbnailVisible:
      typeof raw.referenceThumbnailVisible === "boolean"
        ? raw.referenceThumbnailVisible
        : undefined,
    contactShadowApplied:
      typeof raw.contactShadowApplied === "boolean"
        ? raw.contactShadowApplied
        : undefined,
    floorAlignmentDelta:
      Number.isFinite(Number(raw.floorAlignmentDelta)) ? Number(raw.floorAlignmentDelta) : undefined,
    finalCharacterScale:
      Number.isFinite(Number(raw.finalCharacterScale)) ? Number(raw.finalCharacterScale) : undefined,
    identityVerificationStatus:
      raw.identityVerificationStatus === "passed" ||
      raw.identityVerificationStatus === "manual_review" ||
      raw.identityVerificationStatus === "failed" ||
      raw.identityVerificationStatus === "not_run"
        ? raw.identityVerificationStatus
        : undefined,
    identityScore:
      Number.isFinite(Number(raw.identityScore)) ? Math.max(0, Math.min(100, Number(raw.identityScore))) : undefined,
    identityFlags: sanitizeStringList(raw.identityFlags),
    featureScores:
      raw.featureScores && typeof raw.featureScores === "object"
        ? {
            eyes: Math.max(0, Math.min(100, Number(raw.featureScores.eyes) || 0)),
            gills: Math.max(0, Math.min(100, Number(raw.featureScores.gills) || 0)),
            freckles: Math.max(0, Math.min(100, Number(raw.featureScores.freckles) || 0)),
            mouth: Math.max(0, Math.min(100, Number(raw.featureScores.mouth) || 0)),
            headShape: Math.max(0, Math.min(100, Number(raw.featureScores.headShape) || 0)),
            bodyProportions: Math.max(0, Math.min(100, Number(raw.featureScores.bodyProportions) || 0)),
            color: Math.max(0, Math.min(100, Number(raw.featureScores.color) || 0)),
            expression: Math.max(0, Math.min(100, Number(raw.featureScores.expression) || 0)),
          }
        : undefined,
    generatedAt: sanitizeString(raw.generatedAt) || new Date().toISOString(),
  };
}

function sanitizeJob(raw: any, index: number): SceneGenerationJob | null {
  if (!raw || typeof raw !== "object") return null;

  const id = sanitizeString(raw.id) || `scene_generation_job_${index + 1}`;
  const missionId = sanitizeString(raw.missionId);
  const sceneAssetId = sanitizeString(raw.sceneAssetId);
  const title = sanitizeString(raw.title);
  const visualPrompt = sanitizeString(raw.visualPrompt);
  const targetFolder = sanitizeString(raw.targetFolder);
  const targetFilename = sanitizeString(raw.targetFilename);
  const targetFullPath = sanitizeString(raw.targetFullPath);

  if (
    !id ||
    !missionId ||
    !sceneAssetId ||
    !title ||
    !visualPrompt ||
    !targetFolder ||
    !targetFilename ||
    !targetFullPath
  ) {
    return null;
  }

  const baseJob = {
    id,
    missionId,
    sceneAssetId,
    sceneNumber: Math.max(1, Number(raw.sceneNumber) || index + 1),
    title,
    visualPrompt,
    identityLockVersion: sanitizeString(raw.identityLockVersion) || undefined,
    approvedMascotReferenceUri: sanitizeString(raw.approvedMascotReferenceUri) || undefined,
    approvedMascotReferenceAssetPath:
      sanitizeString(raw.approvedMascotReferenceAssetPath) || undefined,
    mascotReferenceRequired: Boolean(raw.mascotReferenceRequired),
    mascotLockStrength:
      raw.mascotLockStrength === "advisory" ||
      raw.mascotLockStrength === "strong" ||
      raw.mascotLockStrength === "reference_locked"
        ? raw.mascotLockStrength
        : undefined,
    mascotIdentityDescription: sanitizeString(raw.mascotIdentityDescription) || undefined,
    canGeneratePremiumImage: raw.canGeneratePremiumImage === false ? false : Boolean(raw.canGeneratePremiumImage),
    requiresMascotReference:
      raw.requiresMascotReference === false ? false : Boolean(raw.requiresMascotReference),
    generationPriority: Math.max(1, Number(raw.generationPriority) || index + 1),
    fallbackAllowed: raw.fallbackAllowed === false ? false : true,
    targetFolder,
    targetFilename,
    targetFullPath,
    status: sanitizeStatus(raw.status),
    provider: sanitizeProvider(raw.provider),
    qualityChecklist: sanitizeStringList(raw.qualityChecklist),
    mascotConsistencyRules: sanitizeStringList(raw.mascotConsistencyRules),
    autismFriendlyTeachingPurpose: sanitizeString(raw.autismFriendlyTeachingPurpose),
    requiredVisualAction: sanitizeString(raw.requiredVisualAction),
    serviceJobId: sanitizeString(raw.serviceJobId) || undefined,
    assetAttached: Boolean(raw.assetAttached),
    submittedAt: sanitizeString(raw.submittedAt) || undefined,
    startedAt: sanitizeString(raw.startedAt) || undefined,
    completedAt: sanitizeString(raw.completedAt) || undefined,
    errorMessage: sanitizeString(raw.errorMessage) || undefined,
    createdAt: sanitizeString(raw.createdAt) || new Date().toISOString(),
    updatedAt: sanitizeString(raw.updatedAt) || new Date().toISOString(),
  };

  return {
    ...baseJob,
    resultAsset: sanitizeResultAsset(raw.resultAsset, baseJob),
  };
}

async function loadStore(): Promise<SceneGenerationJobLibraryStore> {
  try {
    const raw = await AsyncStorage.getItem(SCENE_GENERATION_JOB_LIBRARY_KEY);
    if (!raw) {
      return { version: 1, jobs: [] };
    }

    const parsed = JSON.parse(raw);
    const jobs = Array.isArray(parsed?.jobs)
      ? parsed.jobs.map(sanitizeJob).filter(Boolean)
      : [];

    return {
      version: 1,
      jobs: jobs as SceneGenerationJob[],
    };
  } catch {
    return { version: 1, jobs: [] };
  }
}

async function saveStore(store: SceneGenerationJobLibraryStore) {
  await AsyncStorage.setItem(
    SCENE_GENERATION_JOB_LIBRARY_KEY,
    JSON.stringify({
      version: 1,
      jobs: store.jobs,
    })
  );
}

export async function loadSceneGenerationJobs(): Promise<SceneGenerationJob[]> {
  const store = await loadStore();
  return store.jobs;
}

export async function upsertSceneGenerationJobs(
  jobs: SceneGenerationJob[]
): Promise<SceneGenerationJob[]> {
  const store = await loadStore();
  const next = [...store.jobs];

  for (const job of jobs) {
    const index = next.findIndex((item) => item.sceneAssetId === job.sceneAssetId);
    if (index >= 0) {
      next[index] = {
        ...job,
        createdAt: next[index].createdAt,
      };
    } else {
      next.unshift(job);
    }
  }

  next.sort((a, b) => {
    if (a.missionId === b.missionId) return a.sceneNumber - b.sceneNumber;
    return b.updatedAt.localeCompare(a.updatedAt);
  });

  await saveStore({
    ...store,
    jobs: next,
  });

  return next;
}

export async function updateSceneGenerationJob(
  updatedJob: SceneGenerationJob
): Promise<SceneGenerationJob[]> {
  return upsertSceneGenerationJobs([updatedJob]);
}
