import AsyncStorage from "@react-native-async-storage/async-storage";

import type { Mission } from "../types/mission-brain";

export const MISSION_LIBRARY_KEY = "yimma.missionLibrary.v1";

type MissionLibraryStore = {
  version: number;
  missions: Mission[];
};

function sanitizeString(value: unknown) {
  return String(value ?? "").trim();
}

function sanitizeStringList(value: unknown) {
  if (!Array.isArray(value)) return [];
  return value.map((item) => sanitizeString(item)).filter(Boolean);
}

function sanitizeOptionalString(value: unknown) {
  const text = sanitizeString(value);
  return text || undefined;
}

function sanitizeMission(raw: any): Mission | null {
  if (!raw || typeof raw !== "object") return null;

  const title = sanitizeString(raw.title);
  const skill = sanitizeString(raw.skill) as Mission["skill"];
  const objective = sanitizeString(raw.objective);

  if (!title || !skill || !objective) return null;

  const steps = Array.isArray(raw.steps)
    ? raw.steps
        .map((step: any, index: number) => {
          const instruction = sanitizeString(step?.instruction);
          if (!instruction) return null;

          return {
            id: sanitizeString(step?.id) || `step_${index + 1}`,
            order: Number(step?.order) || index + 1,
            instruction,
            mascotAction: sanitizeString(step?.mascotAction),
            childAction: sanitizeString(step?.childAction),
            visualCue: sanitizeString(step?.visualCue),
            encouragement: sanitizeString(step?.encouragement),
            completionCheck: sanitizeString(step?.completionCheck),
            repeatCount: Math.max(1, Number(step?.repeatCount) || 1),
            stepType: sanitizeOptionalString(step?.stepType) as Mission["steps"][number]["stepType"],
            bodyCue: sanitizeOptionalString(step?.bodyCue),
            caregiverPrompt: sanitizeOptionalString(step?.caregiverPrompt),
            strategyUsed: sanitizeOptionalString(step?.strategyUsed),
            successMarker: sanitizeOptionalString(step?.successMarker),
          };
        })
        .filter(Boolean)
    : [];

  return {
    id: sanitizeString(raw.id) || `mission_${Date.now()}`,
    title,
    skill,
    objective,
    environment: sanitizeString(raw.environment),
    requiredItems: sanitizeStringList(raw.requiredItems),
    ageRange: sanitizeString(raw.ageRange),
    sensoryLevel: sanitizeString(raw.sensoryLevel),
    communicationLevel: sanitizeString(raw.communicationLevel),
    steps,
    caregiverNote: sanitizeString(raw.caregiverNote),
    reuseStatus: raw.reuseStatus === "approved" ? "approved" : "draft",
    repetitionGuidance: sanitizeString(raw.repetitionGuidance),
    sensoryNotes: sanitizeStringList(raw.sensoryNotes),
    category: sanitizeOptionalString(raw.category) as Mission["category"],
    patternType: sanitizeOptionalString(raw.patternType) as Mission["patternType"],
    emotionalGoal: sanitizeOptionalString(raw.emotionalGoal),
    triggerExamples: sanitizeStringList(raw.triggerExamples),
    coreStrategies: sanitizeStringList(raw.coreStrategies),
    successSignals: sanitizeStringList(raw.successSignals),
    generalizationNote: sanitizeOptionalString(raw.generalizationNote),
  };
}

async function loadStore(): Promise<MissionLibraryStore> {
  try {
    const raw = await AsyncStorage.getItem(MISSION_LIBRARY_KEY);
    if (!raw) {
      return { version: 1, missions: [] };
    }

    const parsed = JSON.parse(raw);
    const missions = Array.isArray(parsed?.missions)
      ? parsed.missions.map(sanitizeMission).filter(Boolean)
      : [];

    return {
      version: 1,
      missions: missions as Mission[],
    };
  } catch {
    return { version: 1, missions: [] };
  }
}

async function saveStore(store: MissionLibraryStore) {
  await AsyncStorage.setItem(
    MISSION_LIBRARY_KEY,
    JSON.stringify({
      version: 1,
      missions: store.missions,
    })
  );
}

export async function loadMissionLibrary(): Promise<Mission[]> {
  const store = await loadStore();
  return store.missions;
}

export async function upsertMissionLibraryMission(mission: Mission): Promise<Mission[]> {
  const store = await loadStore();
  const next = [...store.missions];
  const index = next.findIndex((item) => item.id === mission.id);

  if (index >= 0) {
    next[index] = mission;
  } else {
    next.unshift(mission);
  }

  await saveStore({
    ...store,
    missions: next,
  });

  return next;
}

export async function approveMissionLibraryMission(mission: Mission): Promise<Mission[]> {
  return upsertMissionLibraryMission({
    ...mission,
    reuseStatus: "approved",
  });
}
