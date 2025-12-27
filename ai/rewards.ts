// ai/rewards.ts
// Yimma Rewards Engine: tokens, streaks, badges, and redemptions.

import AsyncStorage from "@react-native-async-storage/async-storage";
import { loadSkills } from "./recommender";

// ---------- Types ----------
export type TxType = "earn" | "spend" | "bonus";

export type RewardTx = {
  id: string;
  type: TxType;
  amount: number; // + for earn/bonus, - for spend
  meta?: Record<string, any>;
  ts: number; // ms epoch
};

export type Badge = {
  id: string;
  label: string;
  ts: number;
};

export type RewardRedemption = {
  id: string;
  rewardId: string;
  name: string;
  cost: number;
  ts: number;
};

export type RewardsState = {
  tokens: number;
  streak: number;
  lastCompletedDay?: string; // YYYY-MM-DD
  weeklyCompletions: number;
  badges: Badge[];
  redemptions: RewardRedemption[];
  tx: RewardTx[];
};

// NOTE: make skill fields optional so we don't fight the current recommender type.
type SkillLike = {
  id: string;
  name?: string;
  area?: string;        // "life" | "communication" | "sensory" | "academic" | "other"
  level?: number;       // optional future field
  weeklyGoal?: number;  // optional future field
};

export type RewardCatalogItem = {
  id: string;
  name: string;
  cost: number;
  active?: boolean;
};

// ---------- Storage ----------
const KEY = "yimma.rewards.state.v1";
const CATALOG_KEY = "yimma.rewards.catalog.v1";

const DEFAULT_STATE: RewardsState = {
  tokens: 0,
  streak: 0,
  lastCompletedDay: undefined,
  weeklyCompletions: 0,
  badges: [],
  redemptions: [],
  tx: [],
};

const DEFAULT_CATALOG: RewardCatalogItem[] = [
  { id: "break-5", name: "5 min break", cost: 3, active: true },
  { id: "snack", name: "Favorite snack", cost: 5, active: true },
  { id: "music-10", name: "10 min music time", cost: 6, active: true },
  { id: "screen-15", name: "15 min screen time", cost: 8, active: true },
  { id: "choice-activity", name: "Choice activity", cost: 10, active: true },
];

// ---------- Public API ----------
export async function loadRewards(): Promise<RewardsState> {
  const raw = await AsyncStorage.getItem(KEY);
  if (!raw) return { ...DEFAULT_STATE };
  try {
    return sanitizeState(JSON.parse(raw) as RewardsState);
  } catch {
    return { ...DEFAULT_STATE };
  }
}

export async function saveRewards(state: RewardsState): Promise<void> {
  await AsyncStorage.setItem(KEY, JSON.stringify(sanitizeState(state)));
}

export async function resetRewards(): Promise<RewardsState> {
  await AsyncStorage.setItem(KEY, JSON.stringify(DEFAULT_STATE));
  return { ...DEFAULT_STATE };
}

export async function getBalance(): Promise<number> {
  const s = await loadRewards();
  return s.tokens;
}

// Catalog
export async function loadCatalog(): Promise<RewardCatalogItem[]> {
  const raw = await AsyncStorage.getItem(CATALOG_KEY);
  if (!raw) {
    await AsyncStorage.setItem(CATALOG_KEY, JSON.stringify(DEFAULT_CATALOG));
    return DEFAULT_CATALOG.slice();
  }
  try {
    return sanitizeCatalog(JSON.parse(raw) as RewardCatalogItem[]);
  } catch {
    return DEFAULT_CATALOG.slice();
  }
}

export async function saveCatalog(items: RewardCatalogItem[]): Promise<void> {
  await AsyncStorage.setItem(CATALOG_KEY, JSON.stringify(sanitizeCatalog(items)));
}

// ---------- NEW small helpers you asked for ----------
/** Bonus tokens granted for a given streak value. */
export function rewardForStreak(streak: number): number {
  // e.g., +2 every full 7-day streak
  return Number.isFinite(streak) && streak > 0 && streak % 7 === 0 ? 2 : 0;
}

/** Tokens awarded for a single action, based on (optional) skill meta. */
export function coinsForAction(skill?: SkillLike): number {
  const base = 1;
  const lvl = clamp(Math.floor(skill?.level ?? 1), 1, 5); // safe default
  const levelBonus = lvl >= 5 ? 2 : lvl >= 3 ? 1 : 0;

  // Encourage ADLs/communication gently
  const area = (skill?.area || "").toLowerCase();
  const areaBonus = ["communication", "life", "sensory"].includes(area) ? 1 : 0;

  return base + levelBonus + areaBonus; // typically 1–4
}

// Earn on task completion. Call after marking the task done.
export async function awardCompletion(skillId: string): Promise<RewardsState> {
  const now = Date.now();
  const today = localYmd(now);

  const [state, skills] = await Promise.all([loadRewards(), loadSkills()]);
  const skill = (skills as SkillLike[]).find((s) => s.id === skillId);

  // 1) Tokens for this completion
  const award = coinsForAction(skill);

  // 2) Streak update
  const prevDay = state.lastCompletedDay;
  const rel = dayRelation(prevDay, today); // "same" | "yesterday" | "gap"
  if (rel === "yesterday") state.streak = (state.streak || 0) + 1;
  else if (rel !== "same") state.streak = 1;
  state.lastCompletedDay = today;

  // 3) Streak bonus (if any)
  const bonus = rewardForStreak(state.streak);
  if (bonus > 0) {
    pushTx(state, "bonus", bonus, { reason: `streak-${state.streak}` }, now);
    ensureBadge(state, `streak-${state.streak}`, `${state.streak}-Day Streak`, now);
  }

  // 4) Milestone badges (lifetime tokens)
  const before = state.tokens;
  const after = before + award + bonus;
  const milestones = [10, 25, 50, 100, 200, 500];
  milestones.forEach((m) => {
    if (before < m && after >= m) ensureBadge(state, `tokens-${m}`, `${m} Tokens Earned`, now);
  });

  // 5) Persist tokens, weekly, tx
  state.tokens = after;
  state.weeklyCompletions = (state.weeklyCompletions || 0) + 1;
  pushTx(state, "earn", award, { skillId, area: skill?.area, level: skill?.level }, now);

  await saveRewards(state);
  return state;
}

// Spend tokens
export async function spendTokens(rewardId: string, name: string, cost: number): Promise<RewardsState> {
  const now = Date.now();
  const state = await loadRewards();
  const c = clamp(Math.floor(cost), 1, 100000);
  if ((state.tokens || 0) < c) throw new Error("Not enough tokens.");
  state.tokens -= c;
  pushTx(state, "spend", -c, { rewardId, name }, now);
  state.redemptions = state.redemptions || [];
  state.redemptions.unshift({ id: genId("redeem"), rewardId, name, cost: c, ts: now });
  await saveRewards(state);
  return state;
}

// Caregiver bonus
export async function grantBonus(amount: number, note?: string): Promise<RewardsState> {
  const now = Date.now();
  const state = await loadRewards();
  const amt = clamp(Math.floor(amount), 1, 100000);
  state.tokens += amt;
  pushTx(state, "bonus", amt, { note }, now);
  await saveRewards(state);
  return state;
}

// Weekly counter reset
export async function resetWeeklyCompletions(): Promise<RewardsState> {
  const s = await loadRewards();
  s.weeklyCompletions = 0;
  await saveRewards(s);
  return s;
}

export async function getBadges(): Promise<Badge[]> {
  const s = await loadRewards();
  return s.badges?.slice() ?? [];
}

// ---------- Internals ----------
function sanitizeState(s: RewardsState): RewardsState {
  const tokens = clamp(Math.floor(s.tokens ?? 0), 0, 1_000_000);
  const streak = clamp(Math.floor(s.streak ?? 0), 0, 10_000);
  const weeklyCompletions = clamp(Math.floor(s.weeklyCompletions ?? 0), 0, 10_000);

  const tx = Array.isArray(s.tx) ? s.tx.slice(0, 500).map(normTx) : [];
  const badges = Array.isArray(s.badges) ? dedupeBadges(s.badges.slice(0, 200)) : [];
  const redemptions = Array.isArray(s.redemptions) ? s.redemptions.slice(0, 200).map(normRedemption) : [];

  const lastCompletedDay =
    s.lastCompletedDay && /^\d{4}-\d{2}-\d{2}$/.test(s.lastCompletedDay) ? s.lastCompletedDay : undefined;

  return { tokens, streak, lastCompletedDay, weeklyCompletions, badges, redemptions, tx };
}

function sanitizeCatalog(items: RewardCatalogItem[]): RewardCatalogItem[] {
  const seen = new Set<string>();
  const arr: RewardCatalogItem[] = [];
  for (const it of items) {
    const id = String(it.id || "").trim();
    if (!id || seen.has(id)) continue;
    arr.push({
      id,
      name: String(it.name || "Reward").trim(),
      cost: clamp(Math.floor(it.cost ?? 1), 1, 100000),
      active: !!it.active,
    });
    seen.add(id);
  }
  return arr.length ? arr : DEFAULT_CATALOG.slice();
}

function normTx(t: RewardTx): RewardTx {
  const type: TxType = t.type === "spend" ? "spend" : t.type === "bonus" ? "bonus" : "earn";
  const amt = Math.round(Number(t.amount || 0));
  return {
    id: String(t.id || genId("tx")),
    type,
    amount: amt,
    meta: t.meta && typeof t.meta === "object" ? t.meta : undefined,
    ts: Number.isFinite(t.ts) ? t.ts : Date.now(),
  };
}

function normRedemption(r: RewardRedemption): RewardRedemption {
  return {
    id: String(r.id || genId("redeem")),
    rewardId: String(r.rewardId || "unknown"),
    name: String(r.name || "Reward"),
    cost: clamp(Math.floor(r.cost ?? 0), 0, 100000),
    ts: Number.isFinite(r.ts) ? r.ts : Date.now(),
  };
}

function dedupeBadges(arr: Badge[]): Badge[] {
  const byId = new Map<string, Badge>();
  for (const b of arr) {
    const id = String(b.id || "");
    if (!id) continue;
    const label = String(b.label || "Badge");
    const ts = Number.isFinite(b.ts) ? b.ts : Date.now();
    if (!byId.has(id)) byId.set(id, { id, label, ts });
  }
  return Array.from(byId.values()).sort((a, b) => a.ts - b.ts);
}

function ensureBadge(state: RewardsState, id: string, label: string, ts: number) {
  state.badges = state.badges || [];
  if (!state.badges.find((b) => b.id === id)) state.badges.push({ id, label, ts });
}

function pushTx(state: RewardsState, type: TxType, amount: number, meta: Record<string, any> | undefined, ts: number) {
  state.tx = state.tx || [];
  state.tx.unshift({ id: genId("tx"), type, amount, meta, ts });
  if (state.tx.length > 500) state.tx = state.tx.slice(0, 500);
}

function clamp(n: number, a: number, b: number) {
  if (!Number.isFinite(n)) return a;
  return Math.max(a, Math.min(b, n));
}

function genId(prefix: string) {
  return `${prefix}_${Math.random().toString(36).slice(2, 10)}_${Date.now().toString(36)}`;
}

function localYmd(ms: number): string {
  const d = new Date(ms);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

function dayRelation(prev?: string, today?: string): "same" | "yesterday" | "gap" {
  if (!prev || !today) return "gap";
  if (prev === today) return "same";
  const p = new Date(prev + "T00:00:00");
  const t = new Date(today + "T00:00:00");
  const diff = Math.round((t.getTime() - p.getTime()) / (24 * 60 * 60 * 1000));
  return diff === 1 ? "yesterday" : "gap";
}
