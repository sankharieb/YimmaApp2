// data/events.ts
import AsyncStorage from "@react-native-async-storage/async-storage";

export type EventRecord = { type: string; ts: number; value?: any; meta?: any };

const KEY = "yimma.events.v1";

// ---- storage helpers ----
async function readAll(): Promise<EventRecord[]> {
  try {
    const raw = await AsyncStorage.getItem(KEY);
    const arr = raw ? JSON.parse(raw) : [];
    return Array.isArray(arr) ? arr : [];
  } catch {
    return [];
  }
}

async function writeAll(all: EventRecord[]) {
  try {
    await AsyncStorage.setItem(KEY, JSON.stringify(all));
  } catch {}
}

// ---- public API ----

export async function emitEvent(
  ev: Omit<EventRecord, "ts"> & Partial<Pick<EventRecord, "ts">>
): Promise<EventRecord> {
  const all = await readAll();
  const rec: EventRecord = {
    type: ev.type,
    ts: typeof ev.ts === "number" ? ev.ts : Date.now(),
    value: ev.value,
    meta: ev.meta,
  };
  all.push(rec);
  await writeAll(all);
  return rec;
}

/** Most-recent-first list (bounded). */
export async function listEvents(limit = 200): Promise<EventRecord[]> {
  const all = await readAll();
  return all.sort((a, b) => b.ts - a.ts).slice(0, limit);
}

/** Time-window query, oldest→newest. */
export async function listEventsBetween(
  start: number,
  end: number
): Promise<EventRecord[]> {
  const all = await readAll();
  return all
    .filter((e) => e.ts >= start && e.ts <= end)
    .sort((a, b) => a.ts - b.ts);
}

/** ✅ Compatibility: used by ai/engine.ts */
export async function getRecentEvents(
  windowMinutes = 60
): Promise<EventRecord[]> {
  const cutoff = Date.now() - windowMinutes * 60_000;
  const all = await readAll();
  return all.filter((e) => e.ts >= cutoff).sort((a, b) => a.ts - b.ts);
}

export async function clearEvents() {
  await AsyncStorage.removeItem(KEY);
}
