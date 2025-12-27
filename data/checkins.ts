// data/checkins.ts
import AsyncStorage from "@react-native-async-storage/async-storage";

export type DailyCheckin = {
  ts: number;              // epoch ms
  mood: "happy" | "calm" | "ok" | "sad" | "tired" | "angry";
  note?: string;
};

const KEY = "yimma.checkins.v1";

async function loadAll(): Promise<DailyCheckin[]> {
  try {
    const raw = await AsyncStorage.getItem(KEY);
    return raw ? (JSON.parse(raw) as DailyCheckin[]) : [];
  } catch {
    return [];
  }
}

async function saveAll(list: DailyCheckin[]) {
  await AsyncStorage.setItem(KEY, JSON.stringify(list));
}

export async function addCheckin(c: DailyCheckin): Promise<void> {
  const list = await loadAll();
  list.push({ ...c, ts: c.ts ?? Date.now() });
  // keep last 365 entries
  await saveAll(list.slice(-365));
}

export async function getRecentCheckins(days = 14): Promise<DailyCheckin[]> {
  const since = Date.now() - days * 24 * 3600 * 1000;
  const all = await loadAll();
  return all.filter((c) => c.ts >= since).sort((a, b) => b.ts - a.ts);
}
