// ai/voicePrefs.ts
// ✅ FULL FILE — Global voice preference (persisted)
// Used by ALL players (Kids Daily + Caregiver) so they stay in sync.

import AsyncStorage from "@react-native-async-storage/async-storage";

const KEY = "yimma.voice.enabled.v1";

export async function getVoiceEnabled(): Promise<boolean> {
  try {
    const v = await AsyncStorage.getItem(KEY);
    if (v === null) return true; // default ON
    return v === "1";
  } catch {
    return true;
  }
}

export async function setVoiceEnabled(next: boolean): Promise<void> {
  try {
    await AsyncStorage.setItem(KEY, next ? "1" : "0");
  } catch {
    // ignore
  }
}