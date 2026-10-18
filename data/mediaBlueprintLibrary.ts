import AsyncStorage from "@react-native-async-storage/async-storage";

import type { MediaBlueprint } from "../types/media-blueprint";

export const MEDIA_BLUEPRINT_LIBRARY_KEY = "yimma.mediaBlueprintLibrary.v1";

type MediaBlueprintLibraryStore = {
  version: number;
  mediaBlueprints: MediaBlueprint[];
};

function sanitizeString(value: unknown) {
  return String(value ?? "").trim();
}

function sanitizeStringList(value: unknown) {
  if (!Array.isArray(value)) return [];
  return value.map((item) => sanitizeString(item)).filter(Boolean);
}

function sanitizeScene(raw: any, index: number) {
  if (!raw || typeof raw !== "object") return null;

  const sceneTitle = sanitizeString(raw.sceneTitle);
  const narration = sanitizeString(raw.narration);
  if (!sceneTitle || !narration) return null;

  return {
    id: sanitizeString(raw.id) || `media_scene_${index + 1}`,
    order: Number(raw.order) || index + 1,
    sceneTitle,
    environment: sanitizeString(raw.environment),
    narration,
    mascot: "Yimma" as const,
    mascotAction: sanitizeString(raw.mascotAction),
    cameraShot:
      raw.cameraShot === "close" || raw.cameraShot === "wide" ? raw.cameraShot : "medium",
    focusObject: sanitizeString(raw.focusObject),
    backgroundElements: sanitizeStringList(raw.backgroundElements),
    animationIntent: sanitizeString(raw.animationIntent),
    childLearningFocus: sanitizeString(raw.childLearningFocus),
    emotionalTone:
      raw.emotionalTone === "encouraging" ||
      raw.emotionalTone === "celebratory" ||
      raw.emotionalTone === "focused" ||
      raw.emotionalTone === "supportive"
        ? raw.emotionalTone
        : "calm",
    durationSeconds: Math.max(1, Number(raw.durationSeconds) || 8),
    qualityGuardrails: sanitizeStringList(raw.qualityGuardrails),
  };
}

function sanitizeMediaBlueprint(raw: any): MediaBlueprint | null {
  if (!raw || typeof raw !== "object") return null;

  const id = sanitizeString(raw.id);
  const sceneScriptId = sanitizeString(raw.sceneScriptId);
  const storyboardId = sanitizeString(raw.storyboardId);
  const missionId = sanitizeString(raw.missionId);
  const title = sanitizeString(raw.title);
  if (!id || !sceneScriptId || !storyboardId || !missionId || !title) return null;

  const scenes = Array.isArray(raw.scenes)
    ? raw.scenes.map(sanitizeScene).filter(Boolean)
    : [];

  return {
    id,
    sceneScriptId,
    storyboardId,
    missionId,
    title,
    environment: sanitizeString(raw.environment),
    scenes: scenes as MediaBlueprint["scenes"],
    reuseStatus: raw.reuseStatus === "approved" ? "approved" : "draft",
  };
}

async function loadStore(): Promise<MediaBlueprintLibraryStore> {
  try {
    const raw = await AsyncStorage.getItem(MEDIA_BLUEPRINT_LIBRARY_KEY);
    if (!raw) {
      return { version: 1, mediaBlueprints: [] };
    }

    const parsed = JSON.parse(raw);
    const mediaBlueprints = Array.isArray(parsed?.mediaBlueprints)
      ? parsed.mediaBlueprints.map(sanitizeMediaBlueprint).filter(Boolean)
      : [];

    return {
      version: 1,
      mediaBlueprints: mediaBlueprints as MediaBlueprint[],
    };
  } catch {
    return { version: 1, mediaBlueprints: [] };
  }
}

async function saveStore(store: MediaBlueprintLibraryStore) {
  await AsyncStorage.setItem(
    MEDIA_BLUEPRINT_LIBRARY_KEY,
    JSON.stringify({
      version: 1,
      mediaBlueprints: store.mediaBlueprints,
    })
  );
}

export async function loadMediaBlueprintLibrary(): Promise<MediaBlueprint[]> {
  const store = await loadStore();
  return store.mediaBlueprints;
}

export async function upsertMediaBlueprintLibraryItem(
  mediaBlueprint: MediaBlueprint
): Promise<MediaBlueprint[]> {
  const store = await loadStore();
  const next = [...store.mediaBlueprints];
  const index = next.findIndex((item) => item.id === mediaBlueprint.id);

  if (index >= 0) {
    next[index] = mediaBlueprint;
  } else {
    next.unshift(mediaBlueprint);
  }

  await saveStore({
    ...store,
    mediaBlueprints: next,
  });

  return next;
}

export async function approveMediaBlueprintLibraryItem(
  mediaBlueprint: MediaBlueprint
): Promise<MediaBlueprint[]> {
  return upsertMediaBlueprintLibraryItem({
    ...mediaBlueprint,
    reuseStatus: "approved",
  });
}
