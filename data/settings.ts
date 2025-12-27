// data/settings.ts
import AsyncStorage from "@react-native-async-storage/async-storage";

export type Settings = {
  voiceRate: number;          // 0.5 â€“ 1.5 (for expo-speech)
  voicePitch: number;         // 0.7 â€“ 1.3
  sfxEnabled: boolean;        // game sounds, confetti pops
  difficulty: "easy" | "normal" | "hard";
  funMode: boolean;           // extra animations/emoji
};

const KEY = "yimma.settings.v1";

const DEFAULTS: Settings = {
  voiceRate: 0.95,
  voicePitch: 1.0,
  sfxEnabled: true,
  difficulty: "normal",
  funMode: true,
};

export async function loadSettings(): Promise<Settings> {
  try {
    const raw = await AsyncStorage.getItem(KEY);
    if (!raw) return { ...DEFAULTS };
    const parsed = JSON.parse(raw) as Partial<Settings>;
    return sanitize({ ...DEFAULTS, ...parsed });
  } catch {
    return { ...DEFAULTS };
  }
}

export async function saveSettings(next: Settings): Promise<void> {
  await AsyncStorage.setItem(KEY, JSON.stringify(sanitize(next)));
}

export async function updateSettings(patch: Partial<Settings>): Promise<Settings> {
  const cur = await loadSettings();
  const next = sanitize({ ...cur, ...patch });
  await saveSettings(next);
  return next;
}

function sanitize(s: Settings): Settings {
  const clamp = (n: number, a: number, b: number) =>
    Number.isFinite(n) ? Math.max(a, Math.min(b, n)) : a;

  const diff = s.difficulty === "easy" || s.difficulty === "hard" ? s.difficulty : "normal";

  return {
    voiceRate: clamp(s.voiceRate ?? 0.95, 0.5, 1.5),
    voicePitch: clamp(s.voicePitch ?? 1.0, 0.7, 1.3),
    sfxEnabled: !!s.sfxEnabled,
    difficulty: diff,
    funMode: !!s.funMode,
  };
}






