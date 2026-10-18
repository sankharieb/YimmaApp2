// domain/rewardEngine.ts
// ✅ Reward Engine (v1.0) — Adaptive Rewards (D)
// - Offline-first (AsyncStorage)
// - Single-child (for now)
// - Adaptive tokens/points based on difficulty (minutes, mode, step position, routine length)
// - Tracks streak + simple badges
//
// Storage:
// - yimma.rewards.v1  => RewardState
//
// Integration points (later):
// - call rewardEngine.onStepComplete({ routine, step, stepIndex })
// - call rewardEngine.onRoutineComplete({ routine })

import AsyncStorage from "@react-native-async-storage/async-storage";

export type RoutineStep = {
  id: string;
  title: string;
  minutes: number;
  tip?: string;
  transitionStyle?: "gentle" | "standard" | "structured";
};

export type Routine = {
  id: string;
  name: string;
  mode: "autism" | "growth";
  createdAt: number;
  updatedAt: number;
  steps: RoutineStep[];
  schedule?: {
    days: number[]; // 0-6
    time: string; // "07:30"
    reminderMinutesBefore?: number;
  };
};

export type BadgeId =
  | "first_steps"
  | "first_routine"
  | "three_day_streak"
  | "seven_day_streak"
  | "fifty_steps"
  | "ten_routines";

export type RewardState = {
  // core currency
  totalTokens: number;

  // progress
  totalStepsCompleted: number;
  totalRoutinesCompleted: number;

  // streak
  weeklyStreak: number; // consecutive days with at least 1 completed step
  lastActiveDay: number; // startOfDay timestamp (ms)

  // points bookkeeping (optional but useful for later dashboards)
  lifetimePoints: number;
  lastEarnedAt: number;

  // badges
  badges: BadgeId[];
};

export type StepCompleteInput = {
  routine: Routine;
  step: RoutineStep;
  stepIndex: number; // 0-based
};

export type RoutineCompleteInput = {
  routine: Routine;
};

export type RewardResult = {
  state: RewardState;
  awardedTokens: number;
  awardedPoints: number;
  badgesUnlocked: BadgeId[];
};

const KEY = "yimma.rewards.v1";

// ---------- helpers ----------
function clamp(n: number, min: number, max: number) {
  return Math.max(min, Math.min(max, n));
}

function startOfDay(ts: number) {
  const d = new Date(ts);
  d.setHours(0, 0, 0, 0);
  return d.getTime();
}

function daysBetween(aStartOfDay: number, bStartOfDay: number) {
  const ms = 24 * 60 * 60 * 1000;
  return Math.round((bStartOfDay - aStartOfDay) / ms);
}

function uniq<T>(arr: T[]): T[] {
  return Array.from(new Set(arr));
}

function defaultState(now = Date.now()): RewardState {
  return {
    totalTokens: 0,
    totalStepsCompleted: 0,
    totalRoutinesCompleted: 0,
    weeklyStreak: 0,
    lastActiveDay: 0,
    lifetimePoints: 0,
    lastEarnedAt: now,
    badges: [],
  };
}

async function readState(): Promise<RewardState> {
  const raw = await AsyncStorage.getItem(KEY);
  if (!raw) return defaultState();
  try {
    const parsed = JSON.parse(raw) as RewardState;
    // basic shape hardening
    return {
      ...defaultState(),
      ...parsed,
      badges: Array.isArray(parsed?.badges) ? (parsed.badges as BadgeId[]) : [],
    };
  } catch {
    return defaultState();
  }
}

async function writeState(state: RewardState) {
  await AsyncStorage.setItem(KEY, JSON.stringify(state));
}

// ---------- adaptive scoring ----------
/**
 * Adaptive difficulty model (simple + predictable):
 * - durationFactor: longer minutes => higher
 * - modeFactor: autism slightly higher (structure work is harder)
 * - positionFactor: later steps slightly higher (fatigue)
 *
 * Tokens are the currency; points mirror tokens for now (future analytics).
 */
function calcStepDifficulty(stepMinutes: number, mode: Routine["mode"], stepIndex: number) {
  // duration bucket (1..6)
  // 1-2m => 1, 3-4m => 2, 5-7m => 3, 8-12m => 4, 13-20m => 5, 21m+ => 6
  let durationFactor = 1;
  if (stepMinutes <= 2) durationFactor = 1;
  else if (stepMinutes <= 4) durationFactor = 2;
  else if (stepMinutes <= 7) durationFactor = 3;
  else if (stepMinutes <= 12) durationFactor = 4;
  else if (stepMinutes <= 20) durationFactor = 5;
  else durationFactor = 6;

  const modeFactor = mode === "autism" ? 1.25 : 1.1;

  // position (0..)
  // step 0-1 => 1.00, 2-3 => 1.05, 4-5 => 1.10, 6+ => 1.15
  let positionFactor = 1.0;
  if (stepIndex <= 1) positionFactor = 1.0;
  else if (stepIndex <= 3) positionFactor = 1.05;
  else if (stepIndex <= 5) positionFactor = 1.1;
  else positionFactor = 1.15;

  const raw = durationFactor * modeFactor * positionFactor;
  return raw;
}

function calcStepAward(step: RoutineStep, routine: Routine, stepIndex: number) {
  const mins = clamp(Math.round(Number(step.minutes) || 1), 1, 60);
  const diff = calcStepDifficulty(mins, routine.mode, stepIndex);

  // Tokens:
  // Base 1 token, plus adaptive bump.
  // Example: diff ~2.7 => tokens = 2 or 3 (capped)
  const tokens = clamp(Math.ceil(diff / 1.6), 1, 4); // 1..4 per step
  const points = tokens; // keep aligned for now
  return { tokens, points };
}

function calcRoutineBonus(routine: Routine) {
  const steps = routine.steps?.length ?? 0;
  const totalMins = (routine.steps || []).reduce((a, s) => a + clamp(Number(s.minutes) || 1, 1, 60), 0);

  // Routine difficulty:
  // - stepsFactor: 0..6
  // - minutesFactor: 0..8
  // - modeFactor
  const stepsFactor = clamp(Math.ceil(steps / 3), 0, 6); // every 3 steps adds 1
  const minutesFactor = clamp(Math.ceil(totalMins / 10), 0, 8); // every 10 mins adds 1
  const modeFactor = routine.mode === "autism" ? 1.2 : 1.05;

  const raw = (2 + stepsFactor + minutesFactor) * modeFactor;

  // Bonus tokens on completion: 2..12
  const bonusTokens = clamp(Math.round(raw), 2, 12);
  return { bonusTokens, bonusPoints: bonusTokens };
}

// ---------- badges ----------
function computeBadges(state: RewardState): BadgeId[] {
  const unlocked: BadgeId[] = [];

  if (state.totalStepsCompleted >= 1) unlocked.push("first_steps");
  if (state.totalRoutinesCompleted >= 1) unlocked.push("first_routine");

  if (state.weeklyStreak >= 3) unlocked.push("three_day_streak");
  if (state.weeklyStreak >= 7) unlocked.push("seven_day_streak");

  if (state.totalStepsCompleted >= 50) unlocked.push("fifty_steps");
  if (state.totalRoutinesCompleted >= 10) unlocked.push("ten_routines");

  // only return new ones
  return unlocked.filter((b) => !state.badges.includes(b));
}

function applyStreak(state: RewardState, now = Date.now()) {
  const today = startOfDay(now);

  // If first-ever activity
  if (!state.lastActiveDay) {
    return { ...state, lastActiveDay: today, weeklyStreak: 1 };
  }

  const last = startOfDay(state.lastActiveDay);
  const diffDays = daysBetween(last, today);

  // Same day: streak unchanged
  if (diffDays === 0) {
    return { ...state, lastActiveDay: today };
  }

  // Next consecutive day
  if (diffDays === 1) {
    return { ...state, lastActiveDay: today, weeklyStreak: state.weeklyStreak + 1 };
  }

  // Missed days => reset
  return { ...state, lastActiveDay: today, weeklyStreak: 1 };
}

// ---------- public API ----------
export const rewardEngine = {
  /**
   * Read current reward state (safe default if missing/corrupt).
   */
  async getState(): Promise<RewardState> {
    return await readState();
  },

  /**
   * Reset rewards (debug/admin).
   */
  async reset(): Promise<RewardState> {
    const s = defaultState();
    await writeState(s);
    return s;
  },

  /**
   * Adaptive: award based on step difficulty.
   */
  async onStepComplete(input: StepCompleteInput): Promise<RewardResult> {
    const now = Date.now();
    const prev = await readState();

    // streak update (any completed step counts for the day)
    let next = applyStreak(prev, now);

    const { tokens, points } = calcStepAward(input.step, input.routine, input.stepIndex);

    next = {
      ...next,
      totalTokens: next.totalTokens + tokens,
      lifetimePoints: next.lifetimePoints + points,
      totalStepsCompleted: next.totalStepsCompleted + 1,
      lastEarnedAt: now,
    };

    const newBadges = computeBadges(next);
    if (newBadges.length) {
      next = { ...next, badges: uniq([...next.badges, ...newBadges]) };
    }

    await writeState(next);

    return {
      state: next,
      awardedTokens: tokens,
      awardedPoints: points,
      badgesUnlocked: newBadges,
    };
  },

  /**
   * Adaptive: award completion bonus based on routine difficulty.
   */
  async onRoutineComplete(input: RoutineCompleteInput): Promise<RewardResult> {
    const now = Date.now();
    const prev = await readState();

    const { bonusTokens, bonusPoints } = calcRoutineBonus(input.routine);

    let next: RewardState = {
      ...prev,
      totalTokens: prev.totalTokens + bonusTokens,
      lifetimePoints: prev.lifetimePoints + bonusPoints,
      totalRoutinesCompleted: prev.totalRoutinesCompleted + 1,
      lastEarnedAt: now,
    };

    const newBadges = computeBadges(next);
    if (newBadges.length) {
      next = { ...next, badges: uniq([...next.badges, ...newBadges]) };
    }

    await writeState(next);

    return {
      state: next,
      awardedTokens: bonusTokens,
      awardedPoints: bonusPoints,
      badgesUnlocked: newBadges,
    };
  },
};

export default rewardEngine;
