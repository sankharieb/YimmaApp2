// ai/config.ts
import Constants from "expo-constants";

type AiConfig = {
  enabled: boolean;
  logToConsole: boolean;
  storeEvents: boolean;
};

function readExtra(): any {
  // Expo SDK 54: extra can live in Constants.expoConfig?.extra
  // We keep this defensive to avoid crashes if undefined.
  return (Constants as any)?.expoConfig?.extra ?? {};
}

const extra = readExtra();

/**
 * Feature flags:
 * - enabled: master on/off switch
 * - logToConsole: safe debug logging
 * - storeEvents: when true, we write to SQLite (later step)
 *
 * You can override in app.json -> expo.extra
 * Example:
 *   "extra": { "AI_ENABLED": true, "AI_LOG": true }
 */
export const AI_CONFIG: AiConfig = {
  enabled: Boolean(extra?.AI_ENABLED ?? false),
  logToConsole: Boolean(extra?.AI_LOG ?? false),
  storeEvents: Boolean(extra?.AI_STORE ?? true),
};
