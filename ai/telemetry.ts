// ai/telemetry.ts
import { writeAIEvent } from "./storage";

type TelemetryEvent = {
  type: string;
  source: string;
  payload: any;
  created_at: number;
};

const queue: TelemetryEvent[] = [];
let flushing = false;

// Backoff control
let retryCount = 0;
let nextFlushAt = 0;

function now() {
  return Date.now();
}

function sleep(ms: number) {
  return new Promise((res) => setTimeout(res, ms));
}

function computeBackoffMs(n: number) {
  // 0 -> 250ms, 1 -> 500ms, 2 -> 1000ms ... capped at 8000ms
  const base = 250 * Math.pow(2, Math.max(0, n));
  return Math.min(8000, base);
}

/**
 * ✅ Primary API
 * - enqueue event
 * - attempt flush (non-blocking)
 */
export async function logAIEvent(type: string, source: string, payload?: any) {
  // Always enqueue first so we never lose events
  queue.push({
    type,
    source,
    payload: payload ?? null,
    created_at: now(),
  });

  // Kick off a flush attempt
  void flushTelemetry();
}

/**
 * ✅ Flush queue safely (sequential writes, avoids AsyncStorage collisions)
 * - safe to call many times; only one flush runs at a time
 */
export async function flushTelemetry() {
  if (flushing) return;

  // backoff gate
  const t = now();
  if (t < nextFlushAt) return;

  flushing = true;

  try {
    while (queue.length) {
      const evt = queue[0];

      // Attempt write
      await writeAIEvent(evt);

      // Success: remove from queue, reset retry
      queue.shift();
      retryCount = 0;
      nextFlushAt = 0;
    }
  } catch (e) {
    // Failed: keep event in queue and schedule retry
    retryCount += 1;
    const waitMs = computeBackoffMs(retryCount);
    nextFlushAt = now() + waitMs;

    // Don't crash kid flows
    // eslint-disable-next-line no-console
    console.log("telemetry flush failed (will retry):", e);

    // Schedule retry in the background (but not "async work" for user—just local)
    void (async () => {
      await sleep(waitMs);
      await flushTelemetry();
    })();
  } finally {
    flushing = false;
  }
}

/**
 * Optional helper so your "AI Test" / debug screen can show status.
 */
export function getTelemetryStats() {
  return {
    queued: queue.length,
    flushing,
    retryCount,
    nextFlushAt,
  };
}
