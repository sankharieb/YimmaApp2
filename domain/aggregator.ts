// domain/aggregator.ts
import { listEvents } from "@data/events";
import type { DayBucket, EventRecord, SevenDaySummary } from "./models";

/**
 * Returns a 7-day rollup ending at `nowTs`.
 * - start/end are Date objects
 * - days[] contains per-day counts + raw details (EventRecord[])
 */
export async function getLast7DaySummary(nowTs = Date.now()): Promise<SevenDaySummary> {
  const end = new Date(nowTs);                    // inclusive end (today)
  const start = new Date(end.getTime() - 6 * 864e5); // 7-day window

  // Load all events (you can optimize later with a bounded query if your storage supports it)
  const all = await listEvents();

  // Keep only events inside [start, end] window (by timestamp)
  const windowed = all.filter((e) => e.ts >= start.getTime() && e.ts <= end.getTime());

  // Bucket by YYYY-MM-DD (local date)
  const byKey = new Map<string, EventRecord[]>();
  for (const ev of windowed) {
    const k = isoDate(new Date(ev.ts));
    const arr = byKey.get(k);
    if (arr) arr.push(ev);
    else byKey.set(k, [ev]);
  }

  // Build 7 consecutive day buckets, oldest → newest
  const days: DayBucket[] = [];
  for (let i = 0; i < 7; i++) {
    const d = new Date(start.getTime() + i * 864e5);
    const key = isoDate(d);
    const details = byKey.get(key) ?? [];
    const events = details.length;

    // Optional: per-day emotion label aggregation (if present on value/meta.label)
    const emotionCounts: Record<string, number> = {};
    for (const ev of details) {
      const label =
        (typeof ev.value === "object" && ev.value && (ev.value as any).label) ||
        (typeof ev.meta === "object" && ev.meta && (ev.meta as any).label);
      if (typeof label === "string" && label) {
        emotionCounts[label] = (emotionCounts[label] ?? 0) + 1;
      }
    }

    days.push({
      date: d,
      events,
      details,
      sessions: undefined, // report.ts can infer if not provided
      emotionCounts: Object.keys(emotionCounts).length ? emotionCounts : undefined,
    });
  }

  return { start, end, days };
}

/* ---------------- helpers ---------------- */

function isoDate(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}
