// domain/report.ts
import { getLast7DaySummary } from "./aggregator";
import type {
  EventRecord,
  SessionAggregate,
  SevenDaySummary,
  WeeklyReport,
} from "./models";

/** Build the weekly report from the latest 7-day window. */
export async function getWeeklyReport(nowTs = Date.now()): Promise<WeeklyReport> {
  const sum: SevenDaySummary = await getLast7DaySummary(nowTs);

  const byDay: SessionAggregate[] = sum.days.map((d) => ({
    dateISO: toISODate(d.date),
    events: d.events,
    sessions: d.sessions ?? inferSessions(d.details),
  }));

  // Totals
  const totals = byDay.reduce(
    (acc, r) => {
      acc.events += r.events;
      acc.sessions += r.sessions;
      return acc;
    },
    { events: 0, sessions: 0 }
  );

  // Signals (simple top-key counts from event.type / emotion labels)
  const topSignals = topKeysFromEvents(sum.days.flatMap((d) => d.details));

  // Highlights (light heuristics)
  const highlights: string[] = buildHighlights(byDay, totals, topSignals);

  // Recommendations (very lightweight)
  const recommendations: string[] = buildRecs(byDay, topSignals);

  return {
    window: {
      startISO: toISODate(sum.start),
      endISO: toISODate(sum.end),
    },
    totals,
    byDay,
    highlights,
    topSignals,
    recommendations,
  };
}

/** Render a compact text version suitable for sharing/export. */
export function formatWeeklyReportText(rep: WeeklyReport): string {
  const lines: string[] = [];
  lines.push(`Yimma — Weekly Snapshot`);
  lines.push(`Window: ${rep.window.startISO} → ${rep.window.endISO}`);
  lines.push(`Totals: ${rep.totals.events} events, ${rep.totals.sessions} sessions`);
  lines.push("");

  lines.push("By Day:");
  for (const r of rep.byDay) {
    lines.push(`• ${r.dateISO}: ${r.events} events, ${r.sessions} sessions`);
  }

  if (rep.topSignals?.length) {
    lines.push("");
    lines.push("Top Signals:");
    for (const s of rep.topSignals.slice(0, 5)) {
      lines.push(`• ${s.key}: ${s.count}`);
    }
  }

  if (rep.highlights.length) {
    lines.push("");
    lines.push("Highlights:");
    for (const h of rep.highlights) lines.push(`• ${h}`);
  }

  if (rep.recommendations?.length) {
    lines.push("");
    lines.push("Recommendations:");
    for (const r of rep.recommendations) lines.push(`• ${r}`);
  }

  return lines.join("\n");
}

/* -------------------- helpers -------------------- */

function toISODate(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

/** Infer sessions from gaps ≥ 30 minutes between consecutive events. */
function inferSessions(events: EventRecord[]): number {
  if (!events?.length) return 0;
  const sorted = [...events].sort((a, b) => a.ts - b.ts);
  let sessions = 1;
  for (let i = 1; i < sorted.length; i++) {
    const gap = sorted[i].ts - sorted[i - 1].ts;
    if (gap >= 30 * 60 * 1000) sessions++;
  }
  return sessions;
}

function topKeysFromEvents(events: EventRecord[]): Array<{ key: string; count: number }> {
  const counts = new Map<string, number>();

  for (const ev of events) {
    // count by event type
    bump(counts, `type:${ev.type}`);

    // count specific emotion labels if present
    const maybeLabel =
      (typeof ev.value === "object" && ev.value && (ev.value as any).label) ||
      (typeof ev.meta === "object" && ev.meta && (ev.meta as any).label);
    if (typeof maybeLabel === "string" && maybeLabel) bump(counts, `emotion:${maybeLabel}`);
  }

  return [...counts.entries()]
    .map(([key, count]) => ({ key, count }))
    .sort((a, b) => b.count - a.count);
}

function bump(map: Map<string, number>, key: string) {
  map.set(key, (map.get(key) ?? 0) + 1);
}

function buildHighlights(
  byDay: SessionAggregate[],
  totals: { events: number; sessions: number },
  signals: Array<{ key: string; count: number }>
): string[] {
  const hi: string[] = [];
  if (!byDay.length) return hi;

  const max = byDay.reduce((a, b) => (b.events > a.events ? b : a), byDay[0]);
  const min = byDay.reduce((a, b) => (b.events < a.events ? b : a), byDay[0]);
  const avg = (totals.events / byDay.length).toFixed(1);

  hi.push(`Peak activity on ${max.dateISO} (${max.events} events).`);
  hi.push(`Quietest day ${min.dateISO} (${min.events} events).`);
  hi.push(`Average ${avg} events/day across the week.`);

  const topEmotion = signals.find((s) => s.key.startsWith("emotion:"));
  if (topEmotion) hi.push(`Most frequent emotion: ${topEmotion.key.split(":")[1]} (${topEmotion.count}).`);

  return hi;
}

function buildRecs(
  byDay: SessionAggregate[],
  signals: Array<{ key: string; count: number }>
): string[] {
  const recs: string[] = [];
  const hadCalm = signals.some((s) => s.key.startsWith("type:CALM_"));
  if (!hadCalm) recs.push("Try Calm Kit once daily to build a relaxation habit.");
  const drew = signals.some((s) => s.key.startsWith("type:DRAW"));
  if (!drew) recs.push("Use Drawing + Animate to encourage fine-motor and sequencing.");
  const game = signals.some((s) => s.key.startsWith("type:GAME_"));
  if (!game) recs.push("Play one short game to reinforce attention and memory.");
  if (!recs.length) recs.push("Great consistency! Keep routines and review Insights weekly.");
  return recs;
}
