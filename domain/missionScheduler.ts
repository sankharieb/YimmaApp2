import { loadRoutines, type Routine } from "../ai/routinesStore";
import {
  DAILY_MISSIONS_KEY,
  type RoutineMission,
  parseDailyMissionStore,
  saveDailyMissionShape,
} from "./routineSpine";
import AsyncStorage from "@react-native-async-storage/async-storage";

export const MISSION_SCHEDULES_KEY = "yimma.missionSchedules.v1";

export type MissionScheduleAppKey = "youtube" | "roblox" | "spotify" | "calm_music";

export type MissionSchedule = {
  id: string;
  title: string;
  routineId: string;
  routineName: string;
  daysOfWeek: number[];
  startTime: string;
  autoAssign: boolean;
  appUnlock: {
    enabled: boolean;
    appKeys: MissionScheduleAppKey[];
    minutes: number;
  };
  createdAt: number;
  updatedAt: number;
};

function uid(prefix = "sched") {
  return `${prefix}_${Math.random().toString(36).slice(2)}${Date.now().toString(36)}`;
}

function todayKey(date = new Date()) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

function toSafeText(value: unknown, fallback = "") {
  const text = String(value ?? "").trim();
  return text || fallback;
}

function normalizeTime(value: unknown, fallback = "08:00") {
  const raw = String(value ?? "").trim();
  const match = raw.match(/^(\d{1,2}):(\d{2})$/);
  if (!match) return fallback;
  const hour = Math.max(0, Math.min(23, Number(match[1])));
  const minute = Math.max(0, Math.min(59, Number(match[2])));
  return `${String(hour).padStart(2, "0")}:${String(minute).padStart(2, "0")}`;
}

function normalizeDays(values: unknown): number[] {
  if (!Array.isArray(values)) return [1, 2, 3, 4, 5];
  const next = Array.from(
    new Set(
      values
        .map((value) => Number(value))
        .filter((value) => Number.isInteger(value) && value >= 0 && value <= 6)
    )
  );
  return next.length ? next.sort((a, b) => a - b) : [1, 2, 3, 4, 5];
}

function normalizeAppKeys(values: unknown): MissionScheduleAppKey[] {
  if (!Array.isArray(values)) return [];
  return Array.from(
    new Set(
      values.filter((value) =>
        value === "youtube" ||
        value === "roblox" ||
        value === "spotify" ||
        value === "calm_music"
      )
    )
  ) as MissionScheduleAppKey[];
}

function sanitizeSchedule(raw: any, index: number): MissionSchedule | null {
  if (!raw || typeof raw !== "object") return null;

  return {
    id: toSafeText(raw.id, uid(`sched_${index}`)),
    title: toSafeText(raw.title, "Scheduled Mission"),
    routineId: toSafeText(raw.routineId),
    routineName: toSafeText(raw.routineName, "Routine"),
    daysOfWeek: normalizeDays(raw.daysOfWeek),
    startTime: normalizeTime(raw.startTime, "08:00"),
    autoAssign: raw.autoAssign !== false,
    appUnlock: {
      enabled: Boolean(raw.appUnlock?.enabled),
      appKeys: normalizeAppKeys(raw.appUnlock?.appKeys),
      minutes: Math.max(1, Math.min(120, Number(raw.appUnlock?.minutes) || 10)),
    },
    createdAt: Number(raw.createdAt) || Date.now(),
    updatedAt: Number(raw.updatedAt) || Date.now(),
  };
}

function scheduleSort(a: MissionSchedule, b: MissionSchedule) {
  if (a.startTime !== b.startTime) return a.startTime.localeCompare(b.startTime);
  return (b.updatedAt ?? 0) - (a.updatedAt ?? 0);
}

export async function loadMissionSchedules(): Promise<MissionSchedule[]> {
  try {
    const raw = await AsyncStorage.getItem(MISSION_SCHEDULES_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .map((item, index) => sanitizeSchedule(item, index))
      .filter(Boolean)
      .sort(scheduleSort) as MissionSchedule[];
  } catch {
    return [];
  }
}

export async function saveMissionSchedules(schedules: MissionSchedule[]): Promise<MissionSchedule[]> {
  const clean = (Array.isArray(schedules) ? schedules : [])
    .map((item, index) => sanitizeSchedule(item, index))
    .filter(Boolean)
    .sort(scheduleSort) as MissionSchedule[];
  await AsyncStorage.setItem(MISSION_SCHEDULES_KEY, JSON.stringify(clean));
  return clean;
}

export async function upsertMissionSchedule(
  schedule: Omit<MissionSchedule, "createdAt" | "updatedAt"> & Partial<Pick<MissionSchedule, "createdAt" | "updatedAt">>
): Promise<MissionSchedule[]> {
  const current = await loadMissionSchedules();
  const createdAt = schedule.createdAt || Date.now();
  const clean = sanitizeSchedule(
    {
      ...schedule,
      createdAt,
      updatedAt: Date.now(),
    },
    current.length
  );

  if (!clean) return current;

  const next = current.some((item) => item.id === clean.id)
    ? current.map((item) => (item.id === clean.id ? clean : item))
    : [...current, clean];
  return saveMissionSchedules(next);
}

export async function deleteMissionSchedule(id: string): Promise<MissionSchedule[]> {
  const current = await loadMissionSchedules();
  const next = current.filter((item) => item.id !== id);
  return saveMissionSchedules(next);
}

function matchesScheduleDay(schedule: MissionSchedule, date = new Date()) {
  return schedule.daysOfWeek.includes(date.getDay());
}

function missionModeForRoutine(routine: Routine): RoutineMission["mode"] {
  const title = routine.name.toLowerCase();
  if (title.includes("calm") || title.includes("breathe")) return "calm";
  if (title.includes("wash") || title.includes("brush") || title.includes("dress")) return "selfcare";
  if (title.includes("help")) return "help";
  if (title.includes("move")) return "move";
  return "routine";
}

function scheduledMissionId(scheduleId: string, dateKey: string, stepId: string) {
  return `sched:${scheduleId}:${dateKey}:${stepId}`;
}

function scheduledMissionListForRoutine(
  schedule: MissionSchedule,
  routine: Routine,
  date = new Date()
): RoutineMission[] {
  const dayKey = todayKey(date);
  const [hourText, minuteText] = schedule.startTime.split(":");
  const startAt = new Date(date);
  startAt.setHours(Number(hourText) || 0, Number(minuteText) || 0, 0, 0);

  return routine.steps.map((step, index) => ({
    id: scheduledMissionId(schedule.id, dayKey, step.id),
    text: step.title,
    mode: missionModeForRoutine(routine),
    status: index === 0 ? "active" : "todo",
    createdAt: startAt.getTime() + index,
    routineId: routine.id,
    routineName: routine.name,
    stepId: step.id,
    stepIndex: index,
    minutes: step.minutes,
    tip: step.tip,
    narration: step.narration,
    mediaKind: step.media?.kind ?? null,
    scheduleId: schedule.id,
    scheduledTime: schedule.startTime,
    unlockAppKeys: schedule.appUnlock.enabled ? schedule.appUnlock.appKeys : undefined,
    unlockMinutes: schedule.appUnlock.enabled ? schedule.appUnlock.minutes : undefined,
  }));
}

export function mergeScheduledMissionsIntoToday(args: {
  existing: RoutineMission[];
  schedules: MissionSchedule[];
  routines: Routine[];
  date?: Date;
}): RoutineMission[] {
  const date = args.date ?? new Date();
  const nowTs = date.getTime();
  const dateKey = todayKey(date);
  const existing = Array.isArray(args.existing) ? args.existing : [];
  const routinesById = new Map(args.routines.map((routine) => [routine.id, routine]));
  const scheduledGroups = args.schedules
    .filter((schedule) => schedule.autoAssign && matchesScheduleDay(schedule, date))
    .map((schedule) => {
      const routine = routinesById.get(schedule.routineId);
      if (!routine || !routine.steps.length) return null;
      return scheduledMissionListForRoutine(schedule, routine, date);
    })
    .filter(Boolean) as RoutineMission[][];

  if (!scheduledGroups.length) return existing;

  const existingById = new Map(existing.map((item) => [item.id, item]));
  const scheduledIds = new Set(
    scheduledGroups.flatMap((group) => group.map((item) => item.id))
  );

  const mergedScheduled = scheduledGroups.flatMap((group) => {
    const fromExisting = group
      .map((item) => {
        const existingItem = existingById.get(item.id);
        return existingItem ? { ...item, ...existingItem } : item;
      })
      .sort((a, b) => (Number(a.stepIndex ?? 0) - Number(b.stepIndex ?? 0)));

    const hasActive = fromExisting.some((item) => item.status === "active");
    const allDone = fromExisting.every((item) => item.status === "done");
    if (!hasActive && !allDone) {
      const nextTodoIndex = fromExisting.findIndex((item) => item.status !== "done");
      if (nextTodoIndex >= 0) {
        const isReadyNow = Number(fromExisting[nextTodoIndex]?.createdAt ?? 0) <= nowTs;
        return fromExisting.map((item, index) =>
          index === nextTodoIndex && isReadyNow
            ? { ...item, status: "active" as const }
            : item.status === "done"
              ? item
              : { ...item, status: "todo" as const }
        );
      }
    }
    return fromExisting;
  });

  const unscheduled = existing.filter((item) => {
    if (scheduledIds.has(item.id)) return false;
    return true;
  });

  return [...unscheduled, ...mergedScheduled].sort((a, b) => {
    const aCreated = Number(a.createdAt ?? 0);
    const bCreated = Number(b.createdAt ?? 0);
    if (aCreated !== bCreated) return aCreated - bCreated;
    return String(a.id).localeCompare(String(b.id));
  });
}

export async function syncScheduledMissionsForToday(date = new Date()): Promise<{
  schedules: MissionSchedule[];
  routines: Routine[];
  missions: RoutineMission[];
}> {
  const [raw, schedules, routines] = await Promise.all([
    AsyncStorage.getItem(DAILY_MISSIONS_KEY),
    loadMissionSchedules(),
    loadRoutines(),
  ]);

  const existing = parseDailyMissionStore(raw);
  const next = mergeScheduledMissionsIntoToday({
    existing,
    schedules,
    routines,
    date,
  });

  const payload = saveDailyMissionShape(raw, next);
  await AsyncStorage.setItem(DAILY_MISSIONS_KEY, payload);

  return { schedules, routines, missions: next };
}
