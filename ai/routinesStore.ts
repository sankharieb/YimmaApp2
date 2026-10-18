// ai/routinesStore.ts
// ✅ Shared Routines Store (v2.4)
// ✅ Single source of truth for Routine Builder + Kids Daily + Routine Player
// ✅ Functions: loadRoutines, saveRoutines, upsertRoutine, deleteRoutine
// ✅ Added active routine helpers for caregiver -> Kids Daily sync
// ✅ Safer loading/saving with routine + step sanitization
// ✅ Keeps current schema stable

import AsyncStorage from "@react-native-async-storage/async-storage";
import type { RoutineActionId, RoutineSceneId } from "./routineVisuals";
import type { CompanionTeachingToolPlan } from "./companionTool";
import { buildStructuredCompanionPlan } from "./companionPlanner";

export type StepMedia = { kind: "image" | "video"; uri: string };

export type RoutineStep = {
  id: string;
  title: string;
  minutes: number;
  tip?: string;
  whyItMatters?: string;
  celebrationLine?: string;
  media?: StepMedia | null;
  narration?: string;
  caregiverNote?: string;
  difficulty?: "too_easy" | "just_right" | "too_hard";
  supportTags?: string[];
  actionId?: RoutineActionId;
  sceneId?: RoutineSceneId;
  companionTeachingPlan?: CompanionTeachingToolPlan;
  originalCompanionTeachingPlan?: CompanionTeachingToolPlan;
};

export type Routine = {
  id: string;
  name: string;
  mode: "autism" | "growth";
  createdAt: number;
  updatedAt: number;
  steps: RoutineStep[];
};

export const ROUTINES_KEY = "yimma.routines.v1";
export const ACTIVE_ROUTINE_KEY = "yimma.activeRoutine.v1";

function uid() {
  return Math.random().toString(36).slice(2) + Date.now().toString(36);
}

function asSafeText(value: unknown, fallback = "") {
  const text = String(value ?? "").trim();
  return text || fallback;
}

function asSafeNumber(value: unknown, fallback: number) {
  const n = Number(value);
  return Number.isFinite(n) ? n : fallback;
}

function sanitizeMedia(raw: any): StepMedia | null {
  if (!raw || typeof raw !== "object") return null;

  const kind = raw.kind === "video" ? "video" : raw.kind === "image" ? "image" : null;
  const uri = asSafeText(raw.uri);

  if (!kind || !uri) return null;
  return { kind, uri };
}

function sanitizeStep(raw: any, index: number): RoutineStep | null {
  if (!raw || typeof raw !== "object") return null;

  const title = asSafeText(raw.title, `Step ${index + 1}`);
  const minutes = Math.max(1, Math.min(60, asSafeNumber(raw.minutes, 3)));

  const actionId =
    raw.actionId === "brush_teeth" ||
    raw.actionId === "wash_hands" ||
    raw.actionId === "bathroom_toilet" ||
    raw.actionId === "get_dressed" ||
    raw.actionId === "shoes_backpack" ||
    raw.actionId === "snack_drink" ||
    raw.actionId === "calm_breathing" ||
    raw.actionId === "wake_up" ||
    raw.actionId === "cleanup_toys" ||
    raw.actionId === "homework_focus" ||
    raw.actionId === "generic"
      ? raw.actionId
      : undefined;

  const companionTeachingPlan = sanitizeCompanionTeachingPlan(raw.companionTeachingPlan) ||
    buildStructuredCompanionPlan({
      stepTitle: title,
      stepTip: asSafeText(raw.tip) || undefined,
      actionId,
      voiceLanguage: "en-US",
    });
  const originalCompanionTeachingPlan =
    sanitizeCompanionTeachingPlan(raw.originalCompanionTeachingPlan) || companionTeachingPlan;

  return {
    id: asSafeText(raw.id, uid()),
    title,
    minutes,
    tip: asSafeText(raw.tip) || undefined,
    whyItMatters: asSafeText(raw.whyItMatters) || undefined,
    celebrationLine: asSafeText(raw.celebrationLine) || undefined,
    media: sanitizeMedia(raw.media),
    narration: asSafeText(raw.narration) || undefined,
    caregiverNote: asSafeText(raw.caregiverNote) || undefined,
    difficulty:
      raw.difficulty === "too_easy" || raw.difficulty === "too_hard"
        ? raw.difficulty
        : "just_right",
    supportTags: Array.isArray(raw.supportTags)
      ? raw.supportTags
          .map((tag) => asSafeText(tag))
          .filter(Boolean)
          .slice(0, 6)
      : [],
    actionId,
    sceneId:
      raw.sceneId === "bathroom" ||
      raw.sceneId === "bedroom" ||
      raw.sceneId === "classroom" ||
      raw.sceneId === "kitchen" ||
      raw.sceneId === "calm_corner" ||
      raw.sceneId === "cleanup_zone"
        ? raw.sceneId
        : undefined,
    companionTeachingPlan,
    originalCompanionTeachingPlan,
  };
}

function sanitizeCompanionTeachingPlan(raw: any): CompanionTeachingToolPlan | undefined {
  if (!raw || typeof raw !== "object") return undefined;
  const actionFamily = asSafeText(raw.actionFamily);
  const primaryPattern = asSafeText(raw.primaryPattern);
  const supportStyle = asSafeText(raw.supportStyle);
  if (!actionFamily || !primaryPattern || !supportStyle) return undefined;

  return {
    actionFamily: actionFamily as CompanionTeachingToolPlan["actionFamily"],
    primaryPattern: primaryPattern as CompanionTeachingToolPlan["primaryPattern"],
    teachingPatterns: Array.isArray(raw.teachingPatterns)
      ? raw.teachingPatterns.map((item: unknown) => asSafeText(item)).filter(Boolean) as CompanionTeachingToolPlan["teachingPatterns"]
      : [primaryPattern as CompanionTeachingToolPlan["primaryPattern"]],
    supportStyle: supportStyle as CompanionTeachingToolPlan["supportStyle"],
    microGoal: asSafeText(raw.microGoal),
    teachLine: asSafeText(raw.teachLine),
    bodyCue: asSafeText(raw.bodyCue),
    completionCue: asSafeText(raw.completionCue),
    whyLine: asSafeText(raw.whyLine),
    fallbackCue: asSafeText(raw.fallbackCue),
    plannerMode:
      raw.plannerMode === "cloud_structured" || raw.plannerMode === "local_structured"
        ? raw.plannerMode
        : "local_structured",
    locked: Boolean(raw.locked),
    caregiverEdited: Boolean(raw.caregiverEdited),
  };
}

function sanitizeRoutine(raw: any, index: number): Routine | null {
  if (!raw || typeof raw !== "object") return null;

  const modeRaw = String(raw.mode ?? "").trim().toLowerCase();
  const mode: "autism" | "growth" = modeRaw === "growth" ? "growth" : "autism";

  const createdAt = asSafeNumber(raw.createdAt, Date.now());
  const updatedAt = asSafeNumber(raw.updatedAt, createdAt);

  const rawSteps = Array.isArray(raw.steps) ? raw.steps : [];
  const steps = rawSteps
    .map((step, stepIndex) => sanitizeStep(step, stepIndex))
    .filter(Boolean) as RoutineStep[];

  return {
    id: asSafeText(raw.id, uid()),
    name: asSafeText(raw.name, `Routine ${index + 1}`),
    mode,
    createdAt,
    updatedAt,
    steps,
  };
}

function safeRoutineArray(raw: string | null): Routine[] {
  if (!raw) return [];

  try {
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];

    return parsed
      .map((item, index) => sanitizeRoutine(item, index))
      .filter(Boolean) as Routine[];
  } catch {
    return [];
  }
}

function sortNewestFirst(list: Routine[]) {
  return [...list].sort((a, b) => (b.updatedAt ?? 0) - (a.updatedAt ?? 0));
}

export async function loadRoutines(): Promise<Routine[]> {
  try {
    const raw = await AsyncStorage.getItem(ROUTINES_KEY);
    return sortNewestFirst(safeRoutineArray(raw));
  } catch {
    return [];
  }
}

export async function saveRoutines(routines: Routine[]): Promise<void> {
  const cleanInput = Array.isArray(routines) ? routines : [];
  const clean = cleanInput
    .map((item, index) => sanitizeRoutine(item, index))
    .filter(Boolean) as Routine[];

  await AsyncStorage.setItem(ROUTINES_KEY, JSON.stringify(sortNewestFirst(clean)));
}

export async function upsertRoutine(routine: Routine): Promise<Routine[]> {
  const cleanRoutine = sanitizeRoutine(routine, 0);
  if (!cleanRoutine) {
    return loadRoutines();
  }

  const list = await loadRoutines();

  const next = list.some((r) => r.id === cleanRoutine.id)
    ? list.map((r) => (r.id === cleanRoutine.id ? cleanRoutine : r))
    : [cleanRoutine, ...list];

  await saveRoutines(next);
  return loadRoutines();
}

export async function deleteRoutine(id: string): Promise<Routine[]> {
  const list = await loadRoutines();
  const next = list.filter((r) => r.id !== id);

  await saveRoutines(next);
  return loadRoutines();
}

export async function setActiveRoutine(routine: Routine | null): Promise<void> {
  if (!routine) {
    await AsyncStorage.removeItem(ACTIVE_ROUTINE_KEY);
    return;
  }

  const cleanRoutine = sanitizeRoutine(routine, 0);
  if (!cleanRoutine) {
    await AsyncStorage.removeItem(ACTIVE_ROUTINE_KEY);
    return;
  }

  await AsyncStorage.setItem(ACTIVE_ROUTINE_KEY, JSON.stringify(cleanRoutine));
}

export async function getActiveRoutine(): Promise<Routine | null> {
  try {
    const raw = await AsyncStorage.getItem(ACTIVE_ROUTINE_KEY);
    if (!raw) return null;

    const parsed = JSON.parse(raw);
    return sanitizeRoutine(parsed, 0);
  } catch {
    return null;
  }
}

export async function clearActiveRoutine(): Promise<void> {
  await AsyncStorage.removeItem(ACTIVE_ROUTINE_KEY);
}
