// ai/regulation.ts
// Lightweight tuning logic for animation cadence based on recent activity.
// Reads recent events directly from data/events to avoid domain/* deps.

import { listEventsBetween } from "../data/events";

export type RegulationTuning = {
  fps: number;          // playback frames per second
  exaggeration: number; // >1 speeds reveal (fewer frames)
};

/** Choose tuning based on the last 24h of event activity. */
export async function chooseTuning(nowTs = Date.now()): Promise<RegulationTuning> {
  try {
    const DAY = 24 * 60 * 60 * 1000;
    const start = nowTs - DAY;
    const recent = await listEventsBetween(start, nowTs);
    const recentEvents = Array.isArray(recent) ? recent.length : 0;

    // Simple heuristic tiers
    if (recentEvents > 25) return { fps: 20, exaggeration: 1.4 };
    if (recentEvents > 10) return { fps: 16, exaggeration: 1.2 };
    if (recentEvents > 5)  return { fps: 14, exaggeration: 1.1 };
    return { fps: 12, exaggeration: 1.0 };
  } catch {
    // Safe default
    return { fps: 12, exaggeration: 1.0 };
  }
}
