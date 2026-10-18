// domain/drawingStore.ts
import AsyncStorage from "@react-native-async-storage/async-storage";
import type { DrawingPayload } from "./drawingTypes";

const KEY_LAST = "yimma.drawing.last.v1";

export async function saveLastDrawing(payload: DrawingPayload) {
  await AsyncStorage.setItem(KEY_LAST, JSON.stringify(payload));
}

export async function loadLastDrawing(): Promise<DrawingPayload | null> {
  const raw = await AsyncStorage.getItem(KEY_LAST);
  if (!raw) return null;
  try {
    return JSON.parse(raw) as DrawingPayload;
  } catch {
    return null;
  }
}

export async function clearLastDrawing() {
  await AsyncStorage.removeItem(KEY_LAST);
}
