// data/checkins.ts
import AsyncStorage from "@react-native-async-storage/async-storage";

export type Mood = "happy" | "calm" | "ok" | "sad" | "tired" | "angry";

export type DailyCheckin = {
  ts: number; // epoch ms
  mood: Mood;
  note?: string;
};

const KEY = "yimma.checkins.v1";

async function loadAll(): Promise<DailyCheckin[]> {
  try {
    const raw = await AsyncStorage.getItem(KEY);
    const list = raw ? (JSON.parse(raw) as DailyCheckin[]) : [];
    // sanitize (in case old data exists)
    return Array.isArray(list) ? list.filter((x) => typeof x?.ts === "number") : [];
  } catch {
    return [];
  }
}

async function saveAll(list: DailyCheckin[]) {
  await AsyncStorage.setItem(KEY, JSON.stringify(list));
}

export async function addCheckin(row: DailyCheckin): Promise<void> {
  const list = await loadAll();
  list.push(row);

  // keep last 1k checkins for sanity
  const trimmed = list.slice(-1000);
  await saveAll(trimmed);
}

export async function getRecentCheckins(limit = 10): Promise<DailyCheckin[]> {
  const list = await loadAll();
  // newest first
  const sorted = [...list].sort((a, b) => b.ts - a.ts);
  return sorted.slice(0, Math.max(1, Math.floor(limit)));
}
