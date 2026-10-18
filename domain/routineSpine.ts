import AsyncStorage from "@react-native-async-storage/async-storage";

import { getActiveRoutine, loadRoutines, type Routine } from "../ai/routinesStore";
import {
  type YimmaPromptLevel,
  type YimmaRoutine,
  type YimmaRoutineDomain,
} from "./coreSpine";
import { loadCarePlan, type CareGoal } from "../data/careplan";
import { loadLogs, type SessionLog } from "../data/sessionLogs";

export const DEFAULT_CHILD_ID = "default-child";
export const DAILY_MISSIONS_KEY = "yimma.dailyMissions.v1";

export type RoutineMissionMode =
  | "routine"
  | "selfcare"
  | "calm"
  | "help"
  | "move"
  | "objects";

export type RoutineMissionStatus = "todo" | "active" | "done";

export type RoutineMission = {
  id: string;
  text: string;
  mode: RoutineMissionMode;
  status: RoutineMissionStatus;
  createdAt: number;
  startedAt?: number;
  completedAt?: number;
  routineId?: string;
  routineName?: string;
  stepId?: string;
  stepIndex?: number;
  minutes?: number;
  tip?: string;
  narration?: string;
  mediaKind?: "image" | "video" | null;
  scheduleId?: string;
  scheduledTime?: string;
  unlockAppKeys?: string[];
  unlockMinutes?: number;
};

export type RoutineMissionCard = {
  id: string;
  title: string;
  routineId?: string;
  routineName?: string;
  scheduleId?: string;
  scheduledTime?: string;
  unlockAppKeys?: string[];
  unlockMinutes?: number;
  mode: RoutineMissionMode;
  status: RoutineMissionStatus;
  totalSteps: number;
  doneSteps: number;
  activeStepIndex: number;
  totalMinutes: number;
  previewTip?: string;
  firstStepId?: string;
  firstStepIndex?: number;
  activeStepId?: string;
  activeStepTitle?: string;
  supportBadge?: "needs_help" | "fading_now" | "mastered";
  supportBadgeStepTitle?: string;
  items: RoutineMission[];
};

export type RoutineSpineSummary = {
  total: number;
  done: number;
  active: number;
  todo: number;
};

export type RoutineProgressRow = {
  routineId: string;
  title: string;
  totalSessions: number;
  totalStepCompletions: number;
  independentSteps: number;
  supportedSteps: number;
  topSupportTags: string[];
  strongestSupportTag?: string;
  hardestStepId?: string;
  hardestStepTitle?: string;
  mostIndependentStepId?: string;
  mostIndependentStepTitle?: string;
  supportBadge?: "needs_help" | "fading_now" | "mastered";
  supportBadgeLabel?: string;
  fadingStepTitle?: string;
  masteredStepTitle?: string;
  needsHelpStepTitle?: string;
  rememberedContext?: "home_only" | "school_only" | "generalized";
  rememberedContextLabel?: string;
  recommendedAction: string;
  completedDays: number;
  assignedDays: number;
  streakDays: number;
  completionRate: number;
  weeklyCompletionRate: number;
  independenceRate: number;
  completedThisWeek: number;
  assignedThisWeek: number;
  lastSessionAt?: number;
  lastCompletedAt?: number;
};

function deriveRememberedContextLabel(tags: string[]) {
  const normalized = tags.map((tag) => normalizeTag(tag));
  const sawHome = normalized.includes("remembered_context_home");
  const sawSchool = normalized.includes("remembered_context_school");
  const sawCommunity = normalized.includes("remembered_context_community");
  const contextCount = Number(sawHome) + Number(sawSchool) + Number(sawCommunity);
  if (contextCount >= 2) {
    return {
      state: "generalized" as const,
      label: "Generalized across places",
    };
  }
  if ((sawHome || sawSchool || sawCommunity) && normalized.includes("remembered_refreshing")) {
    return {
      state: "generalizing_now" as const,
      label: "Generalizing now",
    };
  }
  if (sawSchool) {
    return {
      state: "school_only" as const,
      label: "School only",
    };
  }
  if (sawCommunity) {
    return {
      state: "community_only" as const,
      label: "Community only",
    };
  }
  if (sawHome) {
    return {
      state: "home_only" as const,
      label: "Home only",
    };
  }
  return {
    state: undefined,
    label: undefined,
  };
}

export type RoutineSpineSnapshot = {
  routines: YimmaRoutine[];
  activeRoutine: YimmaRoutine | null;
  missionCards: RoutineMissionCard[];
  nextMission: RoutineMissionCard | null;
  summary: RoutineSpineSummary;
  routineProgress: RoutineProgressRow[];
  dailyMissions: RoutineMission[];
};

function todayKey() {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

export function getRoutineDayKey(date = new Date()) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

export function getRecentRoutineDayKeys(days: number, fromDate = new Date()) {
  const out: string[] = [];

  for (let i = 0; i < days; i += 1) {
    const date = new Date(fromDate);
    date.setDate(fromDate.getDate() - i);
    out.push(getRoutineDayKey(date));
  }

  return out;
}

function asText(value: unknown, fallback = "") {
  const text = String(value ?? "").trim();
  return text || fallback;
}

function asNumber(value: unknown, fallback = 0) {
  const n = Number(value);
  return Number.isFinite(n) ? n : fallback;
}

function normalizeTag(value: unknown) {
  return String(value || "").trim();
}

function collectStepBadge(
  logs: SessionLog[],
  routineId?: string,
  stepId?: string,
  stepTitle?: string
): { badge?: "needs_help" | "fading_now" | "mastered"; stepTitle?: string } {
  const wantedRoutineId = normalizeTag(routineId);
  const wantedStepId = normalizeTag(stepId);
  const wantedStepTitle = normalizeTag(stepTitle).toLowerCase();

  const recent = logs
    .filter((log) => {
      if (log.eventType !== "routine_step_completed") return false;
      if (normalizeTag(log.routineId) !== wantedRoutineId) return false;
      if (wantedStepId && normalizeTag(log.stepId) === wantedStepId) return true;
      if (!wantedStepTitle) return false;
      return normalizeTag(log.note).toLowerCase().includes(wantedStepTitle);
    })
    .sort((a, b) => b.timestamp - a.timestamp)
    .slice(0, 6);

  const tagCounts = new Map<string, number>();
  recent.forEach((log) => {
    (Array.isArray(log.noteTags) ? log.noteTags : []).forEach((tag) => {
      const key = normalizeTag(tag);
      if (!key) return;
      tagCounts.set(key, (tagCounts.get(key) ?? 0) + 1);
    });
  });

  if ((tagCounts.get("independent_ready") ?? 0) > 0) {
    return { badge: "mastered", stepTitle: stepTitle || recent[0]?.note?.split(":").slice(1).join(":").trim() };
  }
  if ((tagCounts.get("fade_support") ?? 0) > 0) {
    return { badge: "fading_now", stepTitle: stepTitle || recent[0]?.note?.split(":").slice(1).join(":").trim() };
  }
  if ((tagCounts.get("build_support") ?? 0) > 0) {
    return { badge: "needs_help", stepTitle: stepTitle || recent[0]?.note?.split(":").slice(1).join(":").trim() };
  }

  return {};
}

function toMissionStatus(value: unknown): RoutineMissionStatus {
  const v = String(value ?? "").trim().toLowerCase();
  if (v === "done") return "done";
  if (v === "active") return "active";
  return "todo";
}

function toRoutineDomain(area: CareGoal["area"]): YimmaRoutineDomain {
  switch (area) {
    case "ADL":
      return "hygiene";
    case "Communication":
      return "communication";
    case "Regulation":
      return "calming";
    case "Community":
      return "community";
    default:
      return "custom";
  }
}

function toPromptLevel(goalArea: CareGoal["area"]): YimmaPromptLevel {
  switch (goalArea) {
    case "Communication":
      return "visual";
    case "Regulation":
      return "gesture";
    default:
      return "verbal";
  }
}

function fromStoredRoutine(routine: Routine, childId: string): YimmaRoutine {
  return {
    id: asText(routine.id),
    childId,
    title: asText(routine.name, "Routine"),
    domain: "custom",
    goal: undefined,
    active: true,
    steps: Array.isArray(routine.steps)
      ? routine.steps.map((step) => ({
          id: asText(step.id),
          title: asText(step.title, "Step"),
          description: undefined,
          promptText: asText(step.tip) || undefined,
          successCriteria: undefined,
          estimatedMinutes: Math.max(1, asNumber(step.minutes, 3)),
          promptLevel: "verbal" as const,
          visualCueUri: step.media?.kind === "image" ? asText(step.media.uri) : undefined,
          narration: asText(step.narration) || undefined,
        }))
      : [],
    createdAt: asNumber(routine.createdAt, Date.now()),
    updatedAt: asNumber(routine.updatedAt, Date.now()),
  };
}

function fromCareGoal(goal: CareGoal, childId: string): YimmaRoutine {
  return {
    id: asText(goal.id),
    childId,
    title: asText(goal.title, "Routine Goal"),
    domain: toRoutineDomain(goal.area),
    goal: asText(goal.notes) || undefined,
    active: Boolean(goal.active),
    steps: Array.isArray(goal.steps)
      ? goal.steps.map((step) => ({
          id: asText(step.id),
          title: asText(step.text, "Step"),
          description: undefined,
          promptText: asText(step.prompt) || undefined,
          successCriteria: asText(step.successCriteria) || undefined,
          estimatedMinutes: Math.max(1, Math.ceil(asNumber(step.durationSec, 60) / 60)),
          promptLevel: toPromptLevel(goal.area),
          visualCueUri: undefined,
          narration: undefined,
        }))
      : [],
    createdAt: Date.now(),
    updatedAt: Date.now(),
  };
}

function dedupeRoutines(list: YimmaRoutine[]): YimmaRoutine[] {
  const seen = new Map<string, YimmaRoutine>();
  for (const routine of list) {
    if (!routine?.id) continue;
    const existing = seen.get(routine.id);
    if (!existing || (routine.updatedAt ?? 0) >= (existing.updatedAt ?? 0)) {
      seen.set(routine.id, routine);
    }
  }
  return Array.from(seen.values()).sort((a, b) => (b.updatedAt ?? 0) - (a.updatedAt ?? 0));
}

export async function loadNormalizedRoutines(
  childId = DEFAULT_CHILD_ID
): Promise<{ routines: YimmaRoutine[]; activeRoutine: YimmaRoutine | null }> {
  const [storedRoutines, activeStoredRoutine, carePlan] = await Promise.all([
    loadRoutines(),
    getActiveRoutine(),
    loadCarePlan(),
  ]);

  const normalized = dedupeRoutines([
    ...(Array.isArray(storedRoutines)
      ? storedRoutines.map((routine) => fromStoredRoutine(routine, childId))
      : []),
    ...((carePlan?.goals ?? [])
      .filter((goal) => goal?.active)
      .map((goal) => fromCareGoal(goal, childId))),
  ]);

  const activeRoutine = activeStoredRoutine
    ? normalized.find((routine) => routine.id === activeStoredRoutine.id) ?? null
    : normalized.find((routine) => routine.active) ?? normalized[0] ?? null;

  return { routines: normalized, activeRoutine };
}

export function sanitizeRoutineMission(raw: any): RoutineMission | null {
  if (!raw || typeof raw !== "object") return null;

  const text = asText(raw.text ?? raw.title);
  if (!text) return null;

  const modeRaw = String(raw.mode ?? "routine").trim().toLowerCase();
  const mode: RoutineMissionMode =
    modeRaw === "routine" ||
    modeRaw === "selfcare" ||
    modeRaw === "calm" ||
    modeRaw === "help" ||
    modeRaw === "move" ||
    modeRaw === "objects"
      ? modeRaw
      : "routine";

  const mediaKindRaw = raw.mediaKind;
  const mediaKind: "image" | "video" | null =
    mediaKindRaw === "image" || mediaKindRaw === "video" ? mediaKindRaw : null;

  const createdAt = Number(raw.createdAt);
  const startedAt = Number(raw.startedAt);
  const completedAt = Number(raw.completedAt);
  const stepIndex = Number(raw.stepIndex ?? raw.startStepIndex);
  const minutes = Number(raw.minutes);
  const unlockMinutes = Number(raw.unlockMinutes);

  return {
    id: asText(raw.id, `${Date.now()}_${Math.random().toString(36).slice(2, 8)}`),
    text,
    mode,
    status: toMissionStatus(raw.status),
    createdAt: Number.isFinite(createdAt) ? createdAt : Date.now(),
    startedAt: Number.isFinite(startedAt) ? startedAt : undefined,
    completedAt: Number.isFinite(completedAt) ? completedAt : undefined,
    routineId: asText(raw.routineId) || undefined,
    routineName: asText(raw.routineName ?? raw.source) || undefined,
    stepId: asText(raw.stepId) || undefined,
    stepIndex: Number.isFinite(stepIndex) ? stepIndex : undefined,
    minutes: Number.isFinite(minutes) ? minutes : undefined,
    tip: asText(raw.tip) || undefined,
    narration: asText(raw.narration) || undefined,
    mediaKind,
    scheduleId: asText(raw.scheduleId) || undefined,
    scheduledTime: asText(raw.scheduledTime) || undefined,
    unlockAppKeys: Array.isArray(raw.unlockAppKeys)
      ? raw.unlockAppKeys.map((item: unknown) => asText(item)).filter(Boolean)
      : undefined,
    unlockMinutes: Number.isFinite(unlockMinutes) ? unlockMinutes : undefined,
  };
}

function sanitizeMissionList(raw: unknown): RoutineMission[] {
  if (!Array.isArray(raw)) return [];
  return raw.map(sanitizeRoutineMission).filter(Boolean) as RoutineMission[];
}

export function parseDailyMissionHistoryStore(
  raw: string | null
): Record<string, RoutineMission[]> {
  if (!raw) return {};

  try {
    const parsed = JSON.parse(raw);

    if (Array.isArray(parsed)) {
      return {
        [todayKey()]: sanitizeMissionList(parsed),
      };
    }

    if (parsed && typeof parsed === "object") {
      const byDay = (parsed as { byDay?: Record<string, unknown> }).byDay;
      if (byDay && typeof byDay === "object") {
        const next: Record<string, RoutineMission[]> = {};
        Object.keys(byDay).forEach((key) => {
          next[key] = sanitizeMissionList(byDay[key]);
        });
        return next;
      }

      if (Array.isArray((parsed as { missions?: unknown[] }).missions)) {
        return {
          [todayKey()]: sanitizeMissionList((parsed as { missions: unknown[] }).missions),
        };
      }

      if (Array.isArray((parsed as { items?: unknown[] }).items)) {
        return {
          [todayKey()]: sanitizeMissionList((parsed as { items: unknown[] }).items),
        };
      }
    }
  } catch {}

  return {};
}

export function parseDailyMissionStore(raw: string | null): RoutineMission[] {
  return parseDailyMissionHistoryStore(raw)[todayKey()] ?? [];
}

export function saveDailyMissionShape(
  raw: string | null,
  next: RoutineMission[]
): string {
  const key = todayKey();

  try {
    if (!raw) {
      return JSON.stringify({ version: 2, byDay: { [key]: next } });
    }

    const parsed = JSON.parse(raw);

    if (Array.isArray(parsed)) {
      return JSON.stringify(next);
    }

    if (parsed && typeof parsed === "object") {
      const byDay =
        parsed.byDay && typeof parsed.byDay === "object" ? parsed.byDay : {};
      return JSON.stringify({
        version: Number(parsed.version) || 2,
        byDay: {
          ...byDay,
          [key]: next,
        },
      });
    }
  } catch {}

  return JSON.stringify({ version: 2, byDay: { [key]: next } });
}

export async function loadDailyMissions(): Promise<RoutineMission[]> {
  const raw = await AsyncStorage.getItem(DAILY_MISSIONS_KEY);
  return parseDailyMissionStore(raw);
}

export async function loadDailyMissionHistory(): Promise<Record<string, RoutineMission[]>> {
  const raw = await AsyncStorage.getItem(DAILY_MISSIONS_KEY);
  return parseDailyMissionHistoryStore(raw);
}

export async function saveDailyMissions(next: RoutineMission[]): Promise<void> {
  const raw = await AsyncStorage.getItem(DAILY_MISSIONS_KEY);
  const payload = saveDailyMissionShape(raw, next);
  await AsyncStorage.setItem(DAILY_MISSIONS_KEY, payload);
}

export function buildRoutineMissionCards(
  list: RoutineMission[],
  logs: SessionLog[] = []
): RoutineMissionCard[] {
  const groups = new Map<string, RoutineMission[]>();

  for (const item of list) {
    const key = item.routineId?.trim() || `single_${item.id}`;
    const current = groups.get(key) ?? [];
    current.push(item);
    groups.set(key, current);
  }

  const cards: RoutineMissionCard[] = [];

  for (const [groupKey, items] of groups.entries()) {
    const sorted = items
      .slice()
      .sort((a, b) => {
        const ai = Number.isFinite(Number(a.stepIndex)) ? Number(a.stepIndex) : 9999;
        const bi = Number.isFinite(Number(b.stepIndex)) ? Number(b.stepIndex) : 9999;
        if (ai !== bi) return ai - bi;
        return Number(a.createdAt ?? 0) - Number(b.createdAt ?? 0);
      });

    const first = sorted[0];
    const active = sorted.find((x) => x.status === "active");
    const todo = sorted.find((x) => x.status === "todo");
    const doneCount = sorted.filter((x) => x.status === "done").length;

    let status: RoutineMissionStatus = "todo";
    if (doneCount === sorted.length && sorted.length > 0) {
      status = "done";
    } else if (sorted.some((x) => x.status === "active")) {
      status = "active";
    }

    const currentStep = active ?? todo ?? first;
    const supportBadgeInfo = collectStepBadge(
      logs,
      first.routineId,
      currentStep?.stepId,
      currentStep?.text
    );

    cards.push({
      id: groupKey,
      title: first.routineName || first.text,
      routineId: first.routineId,
      routineName: first.routineName,
      scheduleId: first.scheduleId,
      scheduledTime: first.scheduledTime,
      unlockAppKeys: Array.isArray(first.unlockAppKeys) ? first.unlockAppKeys : undefined,
      unlockMinutes: first.unlockMinutes,
      mode: first.mode,
      status,
      totalSteps: sorted.length,
      doneSteps: doneCount,
      activeStepIndex: Number.isFinite(Number(currentStep?.stepIndex))
        ? Number(currentStep?.stepIndex)
        : 0,
      totalMinutes: sorted.reduce((sum, item) => {
        const mins = Number(item.minutes);
        return sum + (Number.isFinite(mins) ? mins : 0);
      }, 0),
      previewTip: currentStep?.tip,
      firstStepId: first.stepId,
      firstStepIndex: Number.isFinite(Number(first.stepIndex))
        ? Number(first.stepIndex)
        : 0,
      activeStepId: currentStep?.stepId,
      activeStepTitle: currentStep?.text,
      supportBadge: supportBadgeInfo.badge,
      supportBadgeStepTitle: supportBadgeInfo.stepTitle,
      items: sorted,
    });
  }

  return cards.sort((a, b) => {
    const aActive = a.status === "active" ? 0 : a.status === "todo" ? 1 : 2;
    const bActive = b.status === "active" ? 0 : b.status === "todo" ? 1 : 2;
    if (aActive !== bActive) return aActive - bActive;

    const aCreated = Math.min(...a.items.map((item) => Number(item.createdAt ?? 0)));
    const bCreated = Math.min(...b.items.map((item) => Number(item.createdAt ?? 0)));
    return aCreated - bCreated;
  });
}

export function summarizeRoutineMissionCards(
  cards: RoutineMissionCard[]
): RoutineSpineSummary {
  return {
    total: cards.length,
    done: cards.filter((card) => card.status === "done").length,
    active: cards.filter((card) => card.status === "active").length,
    todo: cards.filter((card) => card.status === "todo").length,
  };
}

export function getNextRoutineMissionCard(
  cards: RoutineMissionCard[]
): RoutineMissionCard | null {
  const active = cards.find((card) => card.status === "active");
  if (active) return active;
  const todo = cards.find((card) => card.status === "todo");
  return todo ?? null;
}

function buildRoutineProgressRows(
  routines: YimmaRoutine[],
  logs: SessionLog[],
  missionHistory: Record<string, RoutineMission[]>
): RoutineProgressRow[] {
  const recentKeys = getRecentRoutineDayKeys(7);

  return routines.map((routine) => {
    const matching = logs.filter((log) => {
      const skillId = String(log.skillId || "");
      return skillId === routine.id || skillId === `routine:${routine.id}`;
    });
    const completionLogs = matching.filter(
      (log) => !log.eventType || log.eventType === "routine_completed"
    );
    const stepLogs = matching.filter((log) => log.eventType === "routine_step_completed");
    const independentSteps = stepLogs.filter(
      (log) => log.promptLevelUsed === "independent"
    ).length;
    const totalStepCompletions = stepLogs.length;
    const supportedSteps = Math.max(0, totalStepCompletions - independentSteps);
    const supportTagCounts = new Map<string, number>();

    stepLogs.forEach((log) => {
      (Array.isArray(log.noteTags) ? log.noteTags : []).forEach((tag) => {
        const key = String(tag || "").trim();
        if (!key) return;
        supportTagCounts.set(key, (supportTagCounts.get(key) ?? 0) + 1);
      });
    });

    const allSupportTags = Array.from(supportTagCounts.entries())
      .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
      .map(([tag]) => tag);
    const topSupportTags = Array.from(supportTagCounts.entries())
      .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
      .filter(
        ([tag]) =>
          tag !== "remembered_context_home" &&
          tag !== "remembered_context_school" &&
          tag !== "remembered_context_community"
      )
      .slice(0, 3)
      .map(([tag]) => tag);
    const strongestSupportTag = topSupportTags[0];
    const rememberedContextInfo = deriveRememberedContextLabel(allSupportTags);

    const stepStats = new Map<
      string,
      { stepId: string; title: string; total: number; independent: number; supported: number }
    >();

    stepLogs.forEach((log) => {
      const stepKey = String(log.stepId || `index:${log.stepIndex ?? "unknown"}`);
      const stepTitleFromNote = String(log.note || "").split(":").slice(1).join(":").trim();
      const current = stepStats.get(stepKey) ?? {
        stepId: String(log.stepId || ""),
        title: stepTitleFromNote || `Step ${Number(log.stepIndex ?? 0) + 1}`,
        total: 0,
        independent: 0,
        supported: 0,
      };

      current.total += 1;
      if (log.promptLevelUsed === "independent") {
        current.independent += 1;
      } else {
        current.supported += 1;
      }

      if (!current.title && stepTitleFromNote) {
        current.title = stepTitleFromNote;
      }

      stepStats.set(stepKey, current);
    });

    const rankedHardSteps = Array.from(stepStats.values()).sort((a, b) => {
      if (b.supported !== a.supported) return b.supported - a.supported;
      return b.total - a.total;
    });
    const rankedIndependentSteps = Array.from(stepStats.values()).sort((a, b) => {
      if (b.independent !== a.independent) return b.independent - a.independent;
      return b.total - a.total;
    });
    const hardestStepId = rankedHardSteps[0]?.supported ? rankedHardSteps[0]?.stepId : undefined;
    const hardestStepTitle = rankedHardSteps[0]?.supported ? rankedHardSteps[0]?.title : undefined;
    const mostIndependentStepId = rankedIndependentSteps[0]?.independent
      ? rankedIndependentSteps[0]?.stepId
      : undefined;
    const mostIndependentStepTitle = rankedIndependentSteps[0]?.independent
      ? rankedIndependentSteps[0]?.title
      : undefined;

    const badgeTagCounts = new Map<string, number>();
    const badgeTagStepTitles = new Map<string, string>();
    stepLogs.forEach((log) => {
      const stepTitleFromNote = String(log.note || "").split(":").slice(1).join(":").trim();
      (Array.isArray(log.noteTags) ? log.noteTags : []).forEach((tag) => {
        const key = normalizeTag(tag);
        if (!key) return;
        badgeTagCounts.set(key, (badgeTagCounts.get(key) ?? 0) + 1);
        if (!badgeTagStepTitles.has(key) && stepTitleFromNote) {
          badgeTagStepTitles.set(key, stepTitleFromNote);
        }
      });
    });

    const masteredStepTitle = badgeTagStepTitles.get("independent_ready");
    const fadingStepTitle = badgeTagStepTitles.get("fade_support");
    const needsHelpStepTitle = badgeTagStepTitles.get("build_support");

    let supportBadge: RoutineProgressRow["supportBadge"];
    let supportBadgeLabel: string | undefined;
    if ((badgeTagCounts.get("build_support") ?? 0) > 0) {
      supportBadge = "needs_help";
      supportBadgeLabel = "Needs Help";
    } else if ((badgeTagCounts.get("independent_ready") ?? 0) > 0) {
      supportBadge = "mastered";
      supportBadgeLabel = "Mastered";
    } else if ((badgeTagCounts.get("fade_support") ?? 0) > 0) {
      supportBadge = "fading_now";
      supportBadgeLabel = "Fading Now";
    }

    const dayEntries = Object.entries(missionHistory)
      .map(([dayKey, items]) => {
        const routineItems = items.filter((item) => item.routineId === routine.id);
        if (!routineItems.length) return null;

        const total = routineItems.length;
        const done = routineItems.filter((item) => item.status === "done").length;
        const isCompleted = total > 0 && done === total;

        return {
          dayKey,
          total,
          done,
          isCompleted,
          lastCompletedAt: routineItems.reduce<number | undefined>((latest, item) => {
            const completedAt = Number(item.completedAt);
            if (!Number.isFinite(completedAt)) return latest;
            if (!Number.isFinite(latest)) return completedAt;
            return Math.max(latest ?? 0, completedAt);
          }, undefined),
        };
      })
      .filter(Boolean) as Array<{
      dayKey: string;
      total: number;
      done: number;
      isCompleted: boolean;
      lastCompletedAt?: number;
    }>;

    const assignedDays = dayEntries.length;
    const completedDays = dayEntries.filter((entry) => entry.isCompleted).length;
    const weeklyEntries = dayEntries.filter((entry) => recentKeys.includes(entry.dayKey));
    const assignedThisWeek = weeklyEntries.length;
    const completedThisWeek = weeklyEntries.filter((entry) => entry.isCompleted).length;

    let streakDays = 0;
    for (const dayKey of recentKeys) {
      const entry = dayEntries.find((item) => item.dayKey === dayKey);
      if (!entry?.isCompleted) break;
      streakDays += 1;
    }

    const lastCompletedAtFromDays = dayEntries.reduce<number | undefined>((latest, entry) => {
      if (!Number.isFinite(entry.lastCompletedAt)) return latest;
      if (!Number.isFinite(latest)) return entry.lastCompletedAt;
      return Math.max(latest ?? 0, entry.lastCompletedAt ?? 0);
    }, undefined);

    const completionRate = assignedDays > 0 ? completedDays / assignedDays : 0;
    const weeklyCompletionRate = assignedThisWeek > 0 ? completedThisWeek / assignedThisWeek : 0;
    const independenceRate =
      totalStepCompletions > 0 ? independentSteps / totalStepCompletions : 0;

    let recommendedAction = "Keep this routine steady and continue practicing.";
    if (completionRate < 0.5 && hardestStepTitle) {
      recommendedAction = `Simplify or shorten "${hardestStepTitle}" before the next run.`;
    } else if (hardestStepTitle && strongestSupportTag === "visual_cue") {
      recommendedAction = `Add or strengthen a visual cue for "${hardestStepTitle}".`;
    } else if (hardestStepTitle && strongestSupportTag === "extra_time") {
      recommendedAction = `Give extra time and slower pacing for "${hardestStepTitle}".`;
    } else if (hardestStepTitle && strongestSupportTag === "modeled_first") {
      recommendedAction = `Model "${hardestStepTitle}" once before asking the child to try.`;
    } else if (hardestStepTitle && strongestSupportTag === "calming_helped") {
      recommendedAction = `Start "${hardestStepTitle}" with a calming support first.`;
    } else if (hardestStepTitle && strongestSupportTag === "transition_hard") {
      recommendedAction = `Use a gentler transition into "${hardestStepTitle}".`;
    } else if (independenceRate < 0.45 && hardestStepTitle) {
      recommendedAction = `Keep practicing "${hardestStepTitle}" with support before fading prompts.`;
    } else if (weeklyCompletionRate >= 0.85 && mostIndependentStepTitle) {
      recommendedAction = `"${mostIndependentStepTitle}" is improving. Keep the current support plan.`;
    }

    return {
      routineId: routine.id,
      title: routine.title,
      totalSessions: completionLogs.length,
      totalStepCompletions,
      independentSteps,
      supportedSteps,
      topSupportTags,
      strongestSupportTag,
      hardestStepId,
      hardestStepTitle,
      mostIndependentStepId,
      mostIndependentStepTitle,
      supportBadge,
      supportBadgeLabel,
      fadingStepTitle,
      masteredStepTitle,
      needsHelpStepTitle,
      rememberedContext: rememberedContextInfo.state,
      rememberedContextLabel: rememberedContextInfo.label,
      recommendedAction,
      lastSessionAt: completionLogs[0]?.timestamp,
      completedDays,
      assignedDays,
      streakDays,
      completionRate,
      weeklyCompletionRate,
      independenceRate,
      completedThisWeek,
      assignedThisWeek,
      lastCompletedAt: lastCompletedAtFromDays ?? completionLogs[0]?.timestamp,
    };
  });
}

export async function loadRoutineSpineSnapshot(
  childId = DEFAULT_CHILD_ID
): Promise<RoutineSpineSnapshot> {
  const [{ routines, activeRoutine }, dailyMissions, logs, missionHistory] = await Promise.all([
    loadNormalizedRoutines(childId),
    loadDailyMissions(),
    loadLogs(),
    loadDailyMissionHistory(),
  ]);

  const missionCards = buildRoutineMissionCards(dailyMissions, logs);

  return {
    routines,
    activeRoutine,
    missionCards,
    nextMission: getNextRoutineMissionCard(missionCards),
    summary: summarizeRoutineMissionCards(missionCards),
    routineProgress: buildRoutineProgressRows(routines, logs, missionHistory),
    dailyMissions,
  };
}
