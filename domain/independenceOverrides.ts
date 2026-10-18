import AsyncStorage from "@react-native-async-storage/async-storage";
import type { YimmaPromptLevel } from "./coreSpine";

const KEY = "yimma.independenceOverrides.v1";
export type ObservedContext = "home" | "school" | "community";
export type GeneralizationOutcome = "worked_well" | "needed_support";

export type StepSupportOverrideMode =
  | "follow_yimma"
  | "hold_support"
  | "fade_now"
  | "independent_now"
  | "remembered_now";

export type StepSupportOverride = {
  routineId: string;
  stepId: string;
  stepTitle?: string;
  mode: StepSupportOverrideMode;
  promptLevel?: YimmaPromptLevel;
  caregiverNote?: string;
  observedContexts?: ObservedContext[];
  observedSchoolExamples?: string[];
  observedCommunityExamples?: string[];
  generalizationOutcome?: GeneralizationOutcome;
  updatedAt: number;
};

type OverrideState = {
  byKey: Record<string, StepSupportOverride>;
};

function buildKey(routineId: string, stepId: string) {
  return `${String(routineId || "").trim()}::${String(stepId || "").trim()}`;
}

async function loadState(): Promise<OverrideState> {
  const raw = await AsyncStorage.getItem(KEY);
  if (!raw) return { byKey: {} };
  try {
    const parsed = JSON.parse(raw);
    return {
      byKey:
        parsed && typeof parsed === "object" && parsed.byKey && typeof parsed.byKey === "object"
          ? parsed.byKey
          : {},
    };
  } catch {
    return { byKey: {} };
  }
}

async function saveState(state: OverrideState) {
  await AsyncStorage.setItem(KEY, JSON.stringify(state));
}

export async function loadStepSupportOverride(
  routineId: string,
  stepId: string
): Promise<StepSupportOverride | null> {
  const state = await loadState();
  return state.byKey[buildKey(routineId, stepId)] ?? null;
}

export async function loadAllStepSupportOverrides(): Promise<StepSupportOverride[]> {
  const state = await loadState();
  return Object.values(state.byKey).sort((a, b) => b.updatedAt - a.updatedAt);
}

export async function saveStepSupportOverride(
  override: Omit<StepSupportOverride, "updatedAt">
): Promise<StepSupportOverride> {
  const state = await loadState();
  const next: StepSupportOverride = {
    ...override,
    updatedAt: Date.now(),
  };
  state.byKey[buildKey(override.routineId, override.stepId)] = next;
  await saveState(state);
  return next;
}

export async function clearStepSupportOverride(routineId: string, stepId: string) {
  const state = await loadState();
  delete state.byKey[buildKey(routineId, stepId)];
  await saveState(state);
}
