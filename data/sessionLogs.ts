// data/sessionLogs.ts
import AsyncStorage from "@react-native-async-storage/async-storage";
import type { YimmaPromptLevel } from "../domain/coreSpine";

const KEY = "yimma.session.v1";

export type SessionLog = {
  id: string;
  skillId: string;
  title?: string;
  timestamp: number;
  eventType?:
    | "routine_completed"
    | "routine_step_completed"
    | "story_started"
    | "story_completed"
    | "story_replayed"
    | "story_helpful"
    | "note";
  routineId?: string;
  stepId?: string;
  stepIndex?: number;
  storyId?: string;
  storyCollectionId?: string;
  storyGoal?: string;
  storyMood?: string;
  storyTheme?: string;
  outcomeTag?: string;
  promptLevelUsed?: YimmaPromptLevel;
  noteTags?: string[];
  note?: string;
  photoUri?: string;
  repsDelta?: number;
  tokensDelta?: number;
  isPrivate?: boolean; // NEW: hidden unless caregiver unlocked
};

export type SessionState = { logs: SessionLog[] };

async function loadState(): Promise<SessionState> {
  const raw = await AsyncStorage.getItem(KEY);
  if (!raw) return { logs: [] };
  try {
    const parsed = JSON.parse(raw);
    return { logs: Array.isArray(parsed.logs) ? parsed.logs : [] };
  } catch {
    return { logs: [] };
  }
}

async function saveState(state: SessionState) {
  await AsyncStorage.setItem(KEY, JSON.stringify(state));
}

export async function addLog(entry: Omit<SessionLog, "id" | "timestamp">) {
  const state = await loadState();
  const id = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  const log: SessionLog = { id, timestamp: Date.now(), ...entry };
  state.logs.unshift(log);
  await saveState(state);
  return log;
}

export async function loadLogs(): Promise<SessionLog[]> {
  const state = await loadState();
  return state.logs;
}

export async function loadLogsForSkill(skillId: string): Promise<SessionLog[]> {
  const state = await loadState();
  return state.logs.filter((l) => l.skillId === skillId);
}

export async function clearLogs() {
  await AsyncStorage.removeItem(KEY);
}






