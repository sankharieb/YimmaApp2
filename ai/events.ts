// ai/events.ts
import { AI_CONFIG } from "./config";

export type AiEventName =
  | "task_created"
  | "task_completed"
  | "task_skipped"
  | "calm_started"
  | "calm_ended"
  | "emotion_selected"
  | "drawing_started"
  | "drawing_ended"
  | "story_started"
  | "story_ended";

export type AiEvent = {
  name: AiEventName;
  ts: number; // epoch ms
  kidId?: string; // optional, if you have profiles later
  payload?: Record<string, any>;
};

function safeConsoleLog(event: AiEvent) {
  if (!AI_CONFIG.logToConsole) return;
  // Keep logs clean and safe (no raw text blobs if you later add them)
  console.log(`[AI] event=${event.name} ts=${event.ts}`, event.payload ?? {});
}

/**
 * Track an event.
 * v1 behavior:
 * - If AI disabled: do nothing (no side effects)
 * - If enabled: log to console (optional), and later we'll store into SQLite.
 */
export function trackAiEvent(
  name: AiEventName,
  payload?: Record<string, any>,
  opts?: { kidId?: string }
) {
  if (!AI_CONFIG.enabled) return;

  const event: AiEvent = {
    name,
    ts: Date.now(),
    kidId: opts?.kidId,
    payload,
  };

  safeConsoleLog(event);

  // SQLite storage will be added in Step 7 (no breaking changes).
  // For now this is intentionally a no-op beyond logging.
}
