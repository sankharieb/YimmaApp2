import AsyncStorage from "@react-native-async-storage/async-storage";

import type { Storyboard } from "../types/storyboard";

export const STORYBOARD_LIBRARY_KEY = "yimma.storyboardLibrary.v1";

type StoryboardLibraryStore = {
  version: number;
  storyboards: Storyboard[];
};

function sanitizeString(value: unknown) {
  return String(value ?? "").trim();
}

function sanitizeScene(raw: any, index: number) {
  if (!raw || typeof raw !== "object") return null;

  const sceneTitle = sanitizeString(raw.sceneTitle);
  const teachingGoal = sanitizeString(raw.teachingGoal);
  if (!sceneTitle || !teachingGoal) return null;

  return {
    id: sanitizeString(raw.id) || `scene_${index + 1}`,
    order: Number(raw.order) || index + 1,
    sceneTitle,
    environment: sanitizeString(raw.environment),
    mascotAction: sanitizeString(raw.mascotAction),
    childFocus: sanitizeString(raw.childFocus),
    teachingGoal,
    visualCue: sanitizeString(raw.visualCue),
    reinforcement: sanitizeString(raw.reinforcement),
  };
}

function sanitizeStoryboard(raw: any): Storyboard | null {
  if (!raw || typeof raw !== "object") return null;

  const id = sanitizeString(raw.id);
  const missionId = sanitizeString(raw.missionId);
  const title = sanitizeString(raw.title);
  if (!id || !missionId || !title) return null;

  const scenes = Array.isArray(raw.scenes)
    ? raw.scenes.map(sanitizeScene).filter(Boolean)
    : [];

  return {
    id,
    missionId,
    title,
    environment: sanitizeString(raw.environment),
    scenes: scenes as Storyboard["scenes"],
    reuseStatus: raw.reuseStatus === "approved" ? "approved" : "draft",
  };
}

async function loadStore(): Promise<StoryboardLibraryStore> {
  try {
    const raw = await AsyncStorage.getItem(STORYBOARD_LIBRARY_KEY);
    if (!raw) {
      return { version: 1, storyboards: [] };
    }

    const parsed = JSON.parse(raw);
    const storyboards = Array.isArray(parsed?.storyboards)
      ? parsed.storyboards.map(sanitizeStoryboard).filter(Boolean)
      : [];

    return {
      version: 1,
      storyboards: storyboards as Storyboard[],
    };
  } catch {
    return { version: 1, storyboards: [] };
  }
}

async function saveStore(store: StoryboardLibraryStore) {
  await AsyncStorage.setItem(
    STORYBOARD_LIBRARY_KEY,
    JSON.stringify({
      version: 1,
      storyboards: store.storyboards,
    })
  );
}

export async function loadStoryboardLibrary(): Promise<Storyboard[]> {
  const store = await loadStore();
  return store.storyboards;
}

export async function upsertStoryboardLibraryItem(storyboard: Storyboard): Promise<Storyboard[]> {
  const store = await loadStore();
  const next = [...store.storyboards];
  const index = next.findIndex((item) => item.id === storyboard.id);

  if (index >= 0) {
    next[index] = storyboard;
  } else {
    next.unshift(storyboard);
  }

  await saveStore({
    ...store,
    storyboards: next,
  });

  return next;
}

export async function approveStoryboardLibraryItem(storyboard: Storyboard): Promise<Storyboard[]> {
  return upsertStoryboardLibraryItem({
    ...storyboard,
    reuseStatus: "approved",
  });
}
