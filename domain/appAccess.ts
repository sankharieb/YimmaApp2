import AsyncStorage from "@react-native-async-storage/async-storage";
import type { MissionScheduleAppKey } from "./missionScheduler";

export const APP_ACCESS_KEY = "yimma.appAccess.v1";
export const APP_ACCESS_EXPIRY_NOTICE_KEY = "yimma.appAccess.expiryNotice.v1";

export type AppAccessGrant = {
  id: string;
  scheduleId?: string;
  routineId?: string;
  sourceMissionId?: string;
  appKeys: MissionScheduleAppKey[];
  startedAt: number;
  expiresAt: number;
  minutes: number;
};

export type AppAccessExpiryNotice = {
  id: string;
  expiredAt: number;
  scheduleId?: string;
  routineId?: string;
  sourceMissionId?: string;
  appKeys: MissionScheduleAppKey[];
  minutes: number;
};

function sanitizeGrant(raw: any, index: number): AppAccessGrant | null {
  if (!raw || typeof raw !== "object") return null;
  const startedAt = Number(raw.startedAt);
  const expiresAt = Number(raw.expiresAt);
  const minutes = Number(raw.minutes);
  const appKeys = Array.isArray(raw.appKeys)
    ? raw.appKeys.filter((value) =>
        value === "youtube" ||
        value === "roblox" ||
        value === "spotify" ||
        value === "calm_music"
      )
    : [];

  if (!appKeys.length) return null;

  return {
    id: String(raw.id || `grant_${index}_${Date.now()}`),
    scheduleId: raw.scheduleId ? String(raw.scheduleId) : undefined,
    routineId: raw.routineId ? String(raw.routineId) : undefined,
    sourceMissionId: raw.sourceMissionId ? String(raw.sourceMissionId) : undefined,
    appKeys,
    startedAt: Number.isFinite(startedAt) ? startedAt : Date.now(),
    expiresAt: Number.isFinite(expiresAt) ? expiresAt : Date.now(),
    minutes: Number.isFinite(minutes) ? minutes : 10,
  };
}

function sanitizeExpiryNotice(raw: any): AppAccessExpiryNotice | null {
  if (!raw || typeof raw !== "object") return null;
  const expiredAt = Number(raw.expiredAt);
  const minutes = Number(raw.minutes);
  const appKeys = Array.isArray(raw.appKeys)
    ? raw.appKeys.filter((value) =>
        value === "youtube" ||
        value === "roblox" ||
        value === "spotify" ||
        value === "calm_music"
      )
    : [];

  if (!appKeys.length) return null;

  return {
    id: String(raw.id || `expired_${Date.now()}`),
    expiredAt: Number.isFinite(expiredAt) ? expiredAt : Date.now(),
    scheduleId: raw.scheduleId ? String(raw.scheduleId) : undefined,
    routineId: raw.routineId ? String(raw.routineId) : undefined,
    sourceMissionId: raw.sourceMissionId ? String(raw.sourceMissionId) : undefined,
    appKeys,
    minutes: Number.isFinite(minutes) ? minutes : 10,
  };
}

export async function loadAppAccessGrants(): Promise<AppAccessGrant[]> {
  try {
    const raw = await AsyncStorage.getItem(APP_ACCESS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .map((item, index) => sanitizeGrant(item, index))
      .filter(Boolean) as AppAccessGrant[];
  } catch {
    return [];
  }
}

export async function saveAppAccessGrants(grants: AppAccessGrant[]): Promise<AppAccessGrant[]> {
  const now = Date.now();
  const clean = (Array.isArray(grants) ? grants : [])
    .map((item, index) => sanitizeGrant(item, index))
    .filter((item): item is AppAccessGrant => Boolean(item && item.expiresAt > now));
  await AsyncStorage.setItem(APP_ACCESS_KEY, JSON.stringify(clean));
  return clean;
}

export async function pruneExpiredAppAccess(): Promise<AppAccessGrant[]> {
  const current = await loadAppAccessGrants();
  const now = Date.now();
  const expired = current.filter((grant) => grant.expiresAt <= now);
  const active = current.filter((grant) => grant.expiresAt > now);
  const existingNotice = await loadPendingAppAccessExpiryNotice();

  if (!existingNotice && expired.length) {
    const latest = expired
      .slice()
      .sort((a, b) => b.expiresAt - a.expiresAt)[0];
    await AsyncStorage.setItem(
      APP_ACCESS_EXPIRY_NOTICE_KEY,
      JSON.stringify({
        id: latest.id,
        expiredAt: latest.expiresAt,
        scheduleId: latest.scheduleId,
        routineId: latest.routineId,
        sourceMissionId: latest.sourceMissionId,
        appKeys: latest.appKeys,
        minutes: latest.minutes,
      })
    );
  }

  return saveAppAccessGrants(active);
}

export async function grantAppAccessWindow(args: {
  scheduleId?: string;
  routineId?: string;
  sourceMissionId?: string;
  appKeys: MissionScheduleAppKey[];
  minutes: number;
}): Promise<AppAccessGrant[]> {
  const current = await pruneExpiredAppAccess();
  const startedAt = Date.now();
  const expiresAt = startedAt + Math.max(1, Math.min(120, args.minutes || 10)) * 60 * 1000;

  const nextGrant: AppAccessGrant = {
    id: `grant_${startedAt}_${Math.random().toString(36).slice(2, 8)}`,
    scheduleId: args.scheduleId,
    routineId: args.routineId,
    sourceMissionId: args.sourceMissionId,
    appKeys: Array.from(new Set(args.appKeys)),
    startedAt,
    expiresAt,
    minutes: Math.max(1, Math.min(120, args.minutes || 10)),
  };

  return saveAppAccessGrants([
    ...current.filter(
      (grant) =>
        !(
          grant.scheduleId &&
          args.scheduleId &&
          grant.scheduleId === args.scheduleId
        )
    ),
    nextGrant,
  ]);
}

export async function getActiveAppAccessSummary() {
  const grants = await pruneExpiredAppAccess();
  const now = Date.now();
  const appMap = new Map<MissionScheduleAppKey, AppAccessGrant>();

  for (const grant of grants) {
    if (grant.expiresAt <= now) continue;
    for (const appKey of grant.appKeys) {
      const existing = appMap.get(appKey);
      if (!existing || existing.expiresAt < grant.expiresAt) {
        appMap.set(appKey, grant);
      }
    }
  }

  return {
    grants,
    appMap,
    now,
  };
}

export async function loadPendingAppAccessExpiryNotice(): Promise<AppAccessExpiryNotice | null> {
  try {
    const raw = await AsyncStorage.getItem(APP_ACCESS_EXPIRY_NOTICE_KEY);
    if (!raw) return null;
    return sanitizeExpiryNotice(JSON.parse(raw));
  } catch {
    return null;
  }
}

export async function clearPendingAppAccessExpiryNotice(): Promise<void> {
  await AsyncStorage.removeItem(APP_ACCESS_EXPIRY_NOTICE_KEY);
}
