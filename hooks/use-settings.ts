// hooks/use-settings.ts
import AsyncStorage from "@react-native-async-storage/async-storage";
import { useCallback, useEffect, useState } from "react";

export type ThemeMode = "system" | "light" | "dark";
export type Difficulty = "easy" | "normal" | "hard";

export type YimmaSettings = {
  soundEnabled: boolean;
  hapticsEnabled: boolean;
  theme: ThemeMode;
  speechRate: number;        // 0.5 â€“ 1.2
  speechVoiceId?: string;    // platform voice id or label
  gameDifficulty: Difficulty;
};

const KEY = "yimma.settings.v2";

export const DEFAULT_SETTINGS: YimmaSettings = {
  soundEnabled: true,
  hapticsEnabled: true,
  theme: "system",
  speechRate: 0.95,
  speechVoiceId: undefined,
  gameDifficulty: "normal",
};

export async function getSettings(): Promise<YimmaSettings> {
  try {
    const raw = await AsyncStorage.getItem(KEY);
    if (!raw) return { ...DEFAULT_SETTINGS };
    const parsed = JSON.parse(raw) as Partial<YimmaSettings>;
    return sanitize({ ...DEFAULT_SETTINGS, ...parsed });
  } catch {
    return { ...DEFAULT_SETTINGS };
  }
}

export async function setSettings(next: YimmaSettings) {
  await AsyncStorage.setItem(KEY, JSON.stringify(sanitize(next)));
}

export function useSettings() {
  const [settings, setSettingsState] = useState<YimmaSettings | null>(null);

  useEffect(() => {
    (async () => {
      setSettingsState(await getSettings());
    })();
  }, []);

  const update = useCallback(async (patch: Partial<YimmaSettings>) => {
    setSettingsState((prev) => {
      const merged = sanitize({ ...(prev ?? DEFAULT_SETTINGS), ...patch });
      // fire and forget persist
      setSettings(merged);
      return merged;
    });
  }, []);

  const reset = useCallback(async () => {
    await setSettings(DEFAULT_SETTINGS);
    setSettingsState({ ...DEFAULT_SETTINGS });
  }, []);

  return { settings, update, reset };
}

function sanitize(s: YimmaSettings): YimmaSettings {
  const rate = Math.min(1.2, Math.max(0.5, Number(s.speechRate ?? DEFAULT_SETTINGS.speechRate)));
  const theme: ThemeMode = s.theme === "dark" ? "dark" : s.theme === "light" ? "light" : "system";
  const diff: Difficulty = s.gameDifficulty === "easy" || s.gameDifficulty === "hard" ? s.gameDifficulty : "normal";
  return {
    soundEnabled: !!s.soundEnabled,
    hapticsEnabled: !!s.hapticsEnabled,
    theme,
    speechRate: rate,
    speechVoiceId: s.speechVoiceId,
    gameDifficulty: diff,
  };
}






