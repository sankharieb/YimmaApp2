// data/profile.ts
import AsyncStorage from "@react-native-async-storage/async-storage";

export type ChildProfile = {
  name?: string;
  age?: number;
  diagnosis?: string;
  favoriteThings?: string[];
  focusAreas?: string[];
};

const KEY = "yimma.profile.v1";

export async function loadProfile(): Promise<ChildProfile | null> {
  try {
    const raw = await AsyncStorage.getItem(KEY);
    return raw ? (JSON.parse(raw) as ChildProfile) : null;
  } catch {
    return null;
  }
}

export async function saveProfile(p: ChildProfile): Promise<void> {
  await AsyncStorage.setItem(KEY, JSON.stringify(p));
}
