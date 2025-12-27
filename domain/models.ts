// domain/models.ts

/** Generic event flowing through Yimma Brain. */
export type EventRecord = {
  ts: number;                // epoch ms
  type: string;              // e.g., "DRAW", "CALM_START", "emotion", "SKILL_REP"
  value?: unknown;           // payload (string | object)
  durationSec?: number;      // optional duration
  meta?: Record<string, unknown>; // extra attributes
};

/** Single day's bucket in a 7-day rollup. */
export type DayBucket = {
  date: Date;                // local day (midnight-based)
  events: number;            // count of events that day
  sessions?: number;         // inferred sessions (30-min gap heuristic)
  details: EventRecord[];    // events for that day (ascending by ts)
};

/** Seven-day summary used by Insights & Reports. */
export type SevenDaySummary = {
  days: DayBucket[];         // ordered oldest → newest (length = 7)
  start: Date;               // start-of-day for window
  end: Date;                 // end-of-day (inclusive) for window
};

/** Lightweight aggregate row for charts/tables. */
export type SessionAggregate = {
  dateISO: string;           // YYYY-MM-DD
  events: number;
  sessions: number;
};

/** Weekly report structure produced by domain/report.ts */
export type WeeklyReport = {
  window: { startISO: string; endISO: string };
  totals: {
    events: number;
    sessions: number;
  };
  byDay: SessionAggregate[];               // 7 rows for charts
  highlights: string[];                    // human-readable bullets
  topSignals?: Array<{ key: string; count: number }>; // e.g., top emotions/actions
  recommendations?: string[];              // next-step suggestions
};

/** Utility: emotion label vocabulary (expand as needed). */
export type EmotionId = "happy" | "sad" | "angry" | "calm" | string;
