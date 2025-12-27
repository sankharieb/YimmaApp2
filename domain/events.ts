// data/events.ts
import AsyncStorage from "@react-native-async-storage/async-storage";
import type { EventRecord } from "@domain/models";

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

export async function emitEvent(e: EventRecord): Promise<void> {
  const list = await loadAll();
  list.push({ ...e, ts: e.ts ?? Date.now() });
  // keep last 5k for sanity
  const trimmed = list.slice(-5000);
  await saveAll(trimmed);
}

export async function listEvents(sinceMs?: number, untilMs?: number): Promise<EventRecord[]> {
  const list = await loadAll();
  return list.filter((e) => {
    if (sinceMs && e.ts < sinceMs) return false;
    if (untilMs && e.ts > untilMs) return false;
    return true;
  });
}
