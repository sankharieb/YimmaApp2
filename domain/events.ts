// domain/events.ts
import type { EventRecord } from "@domain/models";
import AsyncStorage from "@react-native-async-storage/async-storage";

const KEY = "yimma.events.v1";

async function loadAll(): Promise<EventRecord[]> {
  try {
    const raw = await AsyncStorage.getItem(KEY);
    return raw ? (JSON.parse(raw) as EventRecord[]) : [];
  } catch {
    return [];
  }
}

async function saveAll(list: EventRecord[]) {
  await AsyncStorage.setItem(KEY, JSON.stringify(list));
}

/**
 * Accepts any event with a required `type` and guarantees `ts`.
 * Allows extra fields like mode, goalId, points, strokes, wordId, etc.
 */
export async function emitEvent(e: Partial<EventRecord> & { type: string }): Promise<void> {
  const list = await loadAll();

  const record: EventRecord = {
    ts: typeof e.ts === "number" ? e.ts : Date.now(),
    type: e.type,
    ...(e as any),
  };

  list.push(record);

  // keep last 5k for sanity
  const trimmed = list.slice(-5000);
  await saveAll(trimmed);
}

export async function listEvents(sinceMs?: number, untilMs?: number): Promise<EventRecord[]> {
  const list = await loadAll();
  return list.filter((e) => {
    if (typeof sinceMs === "number" && e.ts < sinceMs) return false;
    if (typeof untilMs === "number" && e.ts > untilMs) return false;
    return true;
  });
}
