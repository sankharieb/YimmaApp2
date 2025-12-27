// ai/engine.ts
// Yimma AI Engine — Phase 7 (Balanced / Realistic)

import { getRecentEvents } from "../data/events";
import { loadProfile } from "../data/profile";
import { getWeeklyReps, loadSkills } from "./recommender";
import { loadRewards } from "./rewards";

export type ImpactLevel = "low" | "med" | "high";
export type DifficultyLevel = "easy" | "mod" | "hard";

export type NextBestAction = {
  id: string;
  title: string;
  reason: string;         // short “why”
  confidence: number;     // 0–100
  impact: ImpactLevel;
  difficulty: DifficultyLevel;
  skillId?: string;
  suggestTaskId?: string;
};

export type YimmaAIResult = {
  nbActions: NextBestAction[];
  insights: string[];
  scores: {
    engagement: number;
    stability: number;
    growth: number;
  };
  debug?: Record<string, any>;
};

// ---------------- Internals ----------------

function pct(n: number, min = 0, max = 100) {
  if (!Number.isFinite(n)) return 0;
  return Math.max(min, Math.min(max, Math.round(n)));
}

function uid(prefix: string) {
  return `${prefix}_${Math.random().toString(36).slice(2, 8)}_${Date.now().toString(36)}`;
}

function summarizeMoodVolatility(
  events: Array<{ type: string; value?: string; ts?: number }>
) {
  if (!Array.isArray(events) || events.length === 0) {
    return { volatility: 0, lastEmotion: undefined as string | undefined };
  }
  const emo = events.filter(e => e.type === "EMOTION").slice(-30);
  const lastEmotion = emo.length ? String(emo[emo.length - 1].value || "") : undefined;

  let swings = 0;
  let negatives = 0;
  for (let i = 1; i < emo.length; i++) {
    const prev = String(emo[i - 1].value || "");
    const cur = String(emo[i].value || "");
    if (prev !== cur) swings++;
    if (cur === "angry" || cur === "sad") negatives++;
  }
  const volatility = pct(swings * 10 + negatives * 15, 0, 100);
  return { volatility, lastEmotion };
}

function engagementScore(weeklyReps: Record<string, number>) {
  const total = Object.values(weeklyReps || {}).reduce((a, b) => a + (b || 0), 0);
  // 0 reps → 0, 20+ reps → 100
  return pct((total / 20) * 100);
}

function growthScore(skills: any[], weeklyReps: Record<string, number>) {
  if (!Array.isArray(skills) || skills.length === 0) return 0;
  let got = 0;
  let poss = 0;
  for (const s of skills) {
    const g = Number(s?.weeklyGoal || 0);
    if (g > 0) {
      const reps = Number(weeklyReps?.[s.id] || 0);
      got += Math.min(reps, g);
      poss += g;
    }
  }
  if (poss <= 0) return 0;
  return pct((got / poss) * 100);
}

function stabilityScore(volatility: number) {
  return pct(100 - volatility);
}

function rank(actions: NextBestAction[]): NextBestAction[] {
  const imp = (v: ImpactLevel) => (v === "high" ? 3 : v === "med" ? 2 : 1);
  const diff = (d: DifficultyLevel) => (d === "easy" ? 3 : d === "mod" ? 2 : 1);
  return [...actions].sort(
    (a, b) =>
      b.confidence - a.confidence ||
      imp(b.impact) - imp(a.impact) ||
      diff(a.difficulty) - diff(b.difficulty)
  );
}

// ---------------- Engine ----------------

export async function runEngine(): Promise<YimmaAIResult> {
  let profile: any = {};
  let skills: any[] = [];
  let weekly: Record<string, number> = {};
  let rewards: any = {};
  let events: any[] = [];

  try { profile = (await loadProfile()) || {}; } catch {}
  try { skills = (await loadSkills()) || []; } catch {}
  try { weekly = (await getWeeklyReps()) || {}; } catch {}
  try { rewards = (await loadRewards()) || {}; } catch {}
  try { events = (await getRecentEvents(60)) || []; } catch {}

  const { volatility, lastEmotion } = summarizeMoodVolatility(events);
  const scores = {
    engagement: engagementScore(weekly),
    stability: stabilityScore(volatility),
    growth: growthScore(skills, weekly),
  };

  const topByReps = Object.entries(weekly)
    .sort((a, b) => (b[1] as number) - (a[1] as number))
    .slice(0, 2)
    .map(([sid]) => skills.find(s => s?.id === sid))
    .filter(Boolean) as any[];

  const zeroRepGoals = skills
    .filter(s => (s?.weeklyGoal || 0) > 0 && (weekly[s.id] || 0) === 0)
    .slice(0, 2);

  const candidates: NextBestAction[] = [];

  if (scores.stability < 60 || lastEmotion === "angry" || lastEmotion === "sad") {
    candidates.push({
      id: uid("nba"),
      title: "Do a Calm Reset → 2 min sensory break",
      reason:
        scores.stability < 60
          ? "Recent emotions show volatility; a gentle reset reduces overload before learning."
          : "Last emotion suggests stress; a brief sensory break supports regulation.",
      confidence: 78,
      impact: "med",
      difficulty: "easy",
    });
  }

  if (topByReps.length) {
    const s = topByReps[0];
    candidates.push({
      id: uid("nba"),
      title: `Reinforce strength: ${s.name}`,
      reason: `High engagement this week on ${s.area}. Small win builds motivation.`,
      confidence: 82,
      impact: "med",
      difficulty: "easy",
      skillId: s.id,
      suggestTaskId: s.id,
    });
  }

  if (zeroRepGoals.length) {
    const g = zeroRepGoals[0];
    candidates.push({
      id: uid("nba"),
      title: `Start small: 1-step in ${g.name}`,
      reason: `Goal set but no reps yet. Introduce a single step in a low-stress moment.`,
      confidence: 74,
      impact: "high",
      difficulty: "mod",
      skillId: g.id,
      suggestTaskId: g.id,
    });
  }

  const tokens = Number(rewards?.tokens || 0);
  const streak = Number(rewards?.streak || 0);
  if (tokens < 5 && streak >= 2) {
    candidates.push({
      id: uid("nba"),
      title: "Quick win → pick an easy Life Skill",
      reason: `Streak ${streak} days — keep momentum with a short task and earn tokens.`,
      confidence: 70,
      impact: "med",
      difficulty: "easy",
    });
  }

  if (lastEmotion === "sad" || lastEmotion === "angry") {
    const comm = skills.find(s => /communication/i.test(String(s?.area || s?.name || "")));
    candidates.push({
      id: uid("nba"),
      title: "Practice 1-step communication when calm",
      reason: "Communication skills improve coping; introduce in low-stress moments.",
      confidence: 76,
      impact: "high",
      difficulty: "mod",
      skillId: comm?.id,
      suggestTaskId: comm?.id,
    });
  }

  const nbActions = rank(candidates).slice(0, 3);

  const totalWeekly = Object.values(weekly).reduce(
    (a, b) => a + (Number.isFinite(b as number) ? (b as number) : 0),
    0
  );

  const insights: string[] = [
    `Engagement ${scores.engagement}% — total weekly reps ${totalWeekly}.`,
    `Stability ${scores.stability}% — recent emotion ${lastEmotion ?? "n/a"}.`,
    `Growth ${scores.growth}% toward weekly goals.`,
  ];

  return {
    nbActions,
    insights,
    scores,
    debug: { weekly, volatility, lastEmotion, tokens, streak, skillsCount: skills.length },
  };
}
