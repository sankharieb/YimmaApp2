// data/streaks.ts
import AsyncStorage from "@react-native-async-storage/async-storage";

const KEY = "yimma.streak.v1";

type StreakState = {
  startISO: string;        // when the current streak started
  lastActiveISO: string;   // last date (yyyy-mm-dd) with activity
  count: number;           // consecutive days
};

function todayISO() {
  const d = new Date();
  return d.toISOString().slice(0, 10);
}

export async function getStreak(): Promise<StreakState> {
  const raw = await AsyncStorage.getItem(KEY);
  if (!raw) {
    const iso = todayISO();
    return { startISO: iso, lastActiveISO: "", count: 0 };
  }
  try {
    return JSON.parse(raw) as StreakState;
  } catch {
    const iso = todayISO();
    return { startISO: iso, lastActiveISO: "", count: 0 };
  }
}

export async function markTodayActive(): Promise<StreakState> {
  const curr = await getStreak();
  const today = todayISO();
  if (curr.lastActiveISO === today) return curr; // already counted

  // compute date diff in days
  const last = curr.lastActiveISO ? new Date(curr.lastActiveISO + "T00:00:00Z") : undefined;
  const now = new Date(today + "T00:00:00Z");
  const diff = last ? Math.round((+now - +last) / 86400000) : Infinity;

  let next: StreakState;
  if (!last || diff > 1) {
    // missed a day: reset
    next = { startISO: today, lastActiveISO: today, count: 1 };
  } else {
    // consecutive day
    next = { ...curr, lastActiveISO: today, count: Math.max(1, curr.count + 1) };
  }

  await AsyncStorage.setItem(KEY, JSON.stringify(next));
  return next;
}






