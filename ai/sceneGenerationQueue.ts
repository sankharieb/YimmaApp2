import type { LessonSceneAssetBundle } from "../types/lesson-scene-asset";
import type {
  SceneGenerationJob,
  SceneGenerationJobStatus,
} from "../types/scene-generation-job";

const BRUSH_HAIR_TARGET_FOLDER = "assets/lesson-scenes/brush-hair";
const BRUSH_HAIR_TARGET_ROOT =
  "C:/dev/yimmaapp2-yms87a1fxzrcwyeckuo/assets/lesson-scenes/brush-hair";

function uid(prefix: string) {
  return `${prefix}_${Math.random().toString(36).slice(2, 8)}${Date.now().toString(36)}`;
}

function cleanText(value: unknown, max = 240) {
  return String(value ?? "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, max);
}

function getTargetFilename(sceneNumber: number) {
  if (sceneNumber === 1) return "scene-01-walk-to-mirror.png";
  if (sceneNumber === 2) return "scene-02-find-hairbrush.png";
  if (sceneNumber === 3) return "scene-03-pick-up-brush.png";
  if (sceneNumber === 4) return "scene-04-place-brush-on-hair.png";
  if (sceneNumber === 5) return "scene-05-brush-down-slowly.png";
  if (sceneNumber === 6) return "scene-06-brush-one-side.png";
  if (sceneNumber === 7) return "scene-07-brush-other-side.png";
  if (sceneNumber === 8) return "scene-08-check-mirror.png";
  return "scene-09-celebrate.png";
}

function getInitialStatus(sceneAssetStatus: string): SceneGenerationJobStatus {
  if (sceneAssetStatus === "approved") return "approved";
  return "queued";
}

export function buildSceneGenerationJobs(
  sceneAssetBundle: LessonSceneAssetBundle
): SceneGenerationJob[] {
  const createdAt = new Date().toISOString();

  return sceneAssetBundle.scenes
    .slice()
    .sort((a, b) => a.sceneNumber - b.sceneNumber)
    .map((sceneAsset) => {
      const targetFilename = getTargetFilename(sceneAsset.sceneNumber);

      return {
        id: uid(`scene_generation_job_${sceneAsset.sceneNumber}`),
        missionId: sceneAsset.missionId,
        sceneAssetId: sceneAsset.id,
        sceneNumber: sceneAsset.sceneNumber,
        title: cleanText(sceneAsset.title, 120),
        visualPrompt: cleanText(sceneAsset.visualPrompt, 2600),
        identityLockVersion: sceneAsset.identityLockVersion,
        approvedMascotReferenceUri: sceneAsset.approvedMascotReferenceUri,
        approvedMascotReferenceAssetPath: sceneAsset.approvedMascotReferenceAssetPath,
        mascotReferenceRequired: sceneAsset.mascotReferenceRequired,
        mascotLockStrength: sceneAsset.mascotLockStrength,
        mascotIdentityDescription: sceneAsset.mascotIdentityDescription,
        canGeneratePremiumImage: sceneAsset.canGeneratePremiumImage,
        requiresMascotReference: sceneAsset.requiresMascotReference,
        generationPriority: sceneAsset.generationPriority,
        fallbackAllowed: sceneAsset.fallbackAllowed,
        targetFolder: BRUSH_HAIR_TARGET_FOLDER,
        targetFilename,
        targetFullPath: `${BRUSH_HAIR_TARGET_ROOT}/${targetFilename}`,
        status: getInitialStatus(sceneAsset.status),
        provider: "manual",
        qualityChecklist: sceneAsset.qualityChecklist,
        mascotConsistencyRules: sceneAsset.mascotConsistencyRules,
        autismFriendlyTeachingPurpose: sceneAsset.autismFriendlyTeachingPurpose,
        requiredVisualAction: sceneAsset.requiredVisualAction,
        createdAt,
        updatedAt: createdAt,
      };
    });
}

export function updateSceneGenerationJobStatus(
  job: SceneGenerationJob,
  status: SceneGenerationJobStatus
): SceneGenerationJob {
  return {
    ...job,
    status,
    updatedAt: new Date().toISOString(),
  };
}
