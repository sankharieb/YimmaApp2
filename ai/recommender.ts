// ai/recommender.ts
// ✅ FULL FILE — Recommender (v3.0 YIMMA UPGRADE)
// ✅ Keeps existing structure
// ✅ Backward compatible
// ✅ NEW: feedback-aware signals (likes/dislikes)
// ✅ NEW: smarter recommendation scoring
// ✅ NEW: prepares learning loop foundation
// ✅ NEW: subject preference memory
// ✅ NEW: mood preference memory
// ✅ NEW: goal preference memory
// ✅ NEW: adaptive story hint summary
// ✅ NO BREAKING CHANGES

import AsyncStorage from "@react-native-async-storage/async-storage";

export type Skill = {
  id: string;
  name: string;
  area: "life" | "communication" | "sensory" | "academic" | "other";
};

export type AdaptiveStoryHint = {
  suggestedSkillId?: string;
  suggestedSkillName?: string;
  likedSubjects: string[];
  avoidedSubjects: string[];
  preferredMoods: string[];
  preferredGoals: string[];
  nextHint: string;
};

const SKILLS_KEY = "yimma.skills.v1";
const REPS_KEY = "yimma.reps.v1";
const LIKES_KEY = "yimma.likes.v1";
const DISLIKES_KEY = "yimma.dislikes.v1";

// ✅ NEW
const SUBJECT_LIKES_KEY = "yimma.subject.likes.v1";
const SUBJECT_DISLIKES_KEY = "yimma.subject.dislikes.v1";
const MOOD_LIKES_KEY = "yimma.mood.likes.v1";
const GOAL_LIKES_KEY = "yimma.goal.likes.v1";

type RepMap = Record<string, number>;
type SignalMap = Record<string, number>;

const DEFAULT_SKILLS: Skill[] = [
  { id: "brushing-teeth", name: "Brushing Teeth", area: "life" },
  { id: "getting-dressed", name: "Getting Dressed", area: "life" },
  { id: "grocery-store", name: "Going to the Store", area: "life" },
  { id: "asking-for-help", name: "Asking for Help", area: "communication" },
  { id: "new-food", name: "Trying a New Food", area: "life" },
];

/* ============================
   HELPERS
============================ */

function cleanText(value: unknown): string {
  return String(value ?? "").replace(/\s+/g, " ").trim();
}

function normalizeKey(value: unknown): string {
  return cleanText(value).toLowerCase();
}

function uniqueTopKeys(map: SignalMap, limit = 3): string[] {
  return Object.entries(map)
    .filter(([key]) => !!normalizeKey(key))
    .sort((a, b) => b[1] - a[1])
    .slice(0, limit)
    .map(([key]) => key);
}

function humanize(value: string): string {
  return cleanText(value)
    .split(/[\s_-]+/)
    .filter(Boolean)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(" ");
}

function joinPretty(values: string[]): string {
  const clean = values.filter(Boolean).map((item) => humanize(item));
  if (clean.length === 0) return "";
  if (clean.length === 1) return clean[0];
  if (clean.length === 2) return `${clean[0]} and ${clean[1]}`;
  return `${clean.slice(0, -1).join(", ")}, and ${clean[clean.length - 1]}`;
}

/* ============================
   SKILLS
============================ */

export async function loadSkills(): Promise<Skill[]> {
  try {
    const raw = await AsyncStorage.getItem(SKILLS_KEY);
    if (!raw) {
      await AsyncStorage.setItem(SKILLS_KEY, JSON.stringify(DEFAULT_SKILLS));
      return DEFAULT_SKILLS;
    }

    const parsed: Skill[] = JSON.parse(raw);

    if (!Array.isArray(parsed) || parsed.length === 0) {
      await AsyncStorage.setItem(SKILLS_KEY, JSON.stringify(DEFAULT_SKILLS));
      return DEFAULT_SKILLS;
    }

    return parsed;
  } catch (e) {
    console.warn("[recommender] loadSkills failed, using defaults", e);
    return DEFAULT_SKILLS;
  }
}

export async function saveSkills(skills: Skill[]): Promise<void> {
  try {
    await AsyncStorage.setItem(SKILLS_KEY, JSON.stringify(skills));
  } catch (e) {
    console.warn("[recommender] saveSkills failed", e);
  }
}

/* ============================
   REPS (PRACTICE)
============================ */

async function loadReps(): Promise<RepMap> {
  try {
    const raw = await AsyncStorage.getItem(REPS_KEY);
    if (!raw) return {};
    return JSON.parse(raw) as RepMap;
  } catch (e) {
    console.warn("[recommender] loadReps failed", e);
    return {};
  }
}

async function saveReps(reps: RepMap): Promise<void> {
  try {
    await AsyncStorage.setItem(REPS_KEY, JSON.stringify(reps));
  } catch (e) {
    console.warn("[recommender] saveReps failed", e);
  }
}

export async function logRep(skillId: string): Promise<void> {
  const key = normalizeKey(skillId);
  if (!key) return;

  const reps = await loadReps();
  const current = reps[key] ?? 0;
  const next: RepMap = { ...reps, [key]: current + 1 };
  await saveReps(next);
}

export async function getWeeklyReps(): Promise<RepMap> {
  return await loadReps();
}

/* ============================
   GENERIC MAP STORAGE
============================ */

async function loadMap(key: string): Promise<SignalMap> {
  try {
    const raw = await AsyncStorage.getItem(key);
    if (!raw) return {};
    return JSON.parse(raw) as SignalMap;
  } catch (e) {
    console.warn("[recommender] loadMap failed", key, e);
    return {};
  }
}

async function saveMap(key: string, map: SignalMap): Promise<void> {
  try {
    await AsyncStorage.setItem(key, JSON.stringify(map));
  } catch (e) {
    console.warn("[recommender] saveMap failed", key, e);
  }
}

async function incrementMapValue(key: string, value: string): Promise<void> {
  const normalized = normalizeKey(value);
  if (!normalized) return;

  const map = await loadMap(key);
  map[normalized] = (map[normalized] ?? 0) + 1;
  await saveMap(key, map);
}

/* ============================
   FEEDBACK SIGNALS
============================ */

export async function logLike(skillId: string): Promise<void> {
  await incrementMapValue(LIKES_KEY, skillId);
}

export async function logDislike(skillId: string): Promise<void> {
  await incrementMapValue(DISLIKES_KEY, skillId);
}

/* ============================
   YIMMA MEMORY SIGNALS
============================ */

export async function logLikedSubject(subject: string): Promise<void> {
  await incrementMapValue(SUBJECT_LIKES_KEY, subject);
}

export async function logAvoidedSubject(subject: string): Promise<void> {
  await incrementMapValue(SUBJECT_DISLIKES_KEY, subject);
}

export async function logPreferredMood(mood: string): Promise<void> {
  await incrementMapValue(MOOD_LIKES_KEY, mood);
}

export async function logPreferredGoal(goal: string): Promise<void> {
  await incrementMapValue(GOAL_LIKES_KEY, goal);
}

export async function logStoryReaction(input: {
  skillId?: string;
  liked?: boolean;
  subject?: string;
  mood?: string;
  goal?: string;
}): Promise<void> {
  const tasks: Promise<void>[] = [];

  if (input.skillId) {
    tasks.push(input.liked ? logLike(input.skillId) : logDislike(input.skillId));
  }

  if (input.subject) {
    tasks.push(input.liked ? logLikedSubject(input.subject) : logAvoidedSubject(input.subject));
  }

  if (input.mood && input.liked) {
    tasks.push(logPreferredMood(input.mood));
  }

  if (input.goal && input.liked) {
    tasks.push(logPreferredGoal(input.goal));
  }

  await Promise.all(tasks);
}

/* ============================
   SMART RECOMMENDER
============================ */

export async function suggestNextSkillId(): Promise<string | undefined> {
  const skills = await loadSkills();
  const reps = await loadReps();
  const likes = await loadMap(LIKES_KEY);
  const dislikes = await loadMap(DISLIKES_KEY);
  const goalLikes = await loadMap(GOAL_LIKES_KEY);

  if (skills.length === 0) return undefined;

  let best: Skill | undefined;
  let bestScore = Number.POSITIVE_INFINITY;

  for (const skill of skills) {
    const id = normalizeKey(skill.id);
    const repScore = reps[id] ?? 0;
    const likeBoost = likes[id] ?? 0;
    const dislikePenalty = dislikes[id] ?? 0;

    const goalText = normalizeKey(skill.name);
    const semanticGoalBoost = goalLikes[goalText] ?? 0;

    // lower is better
    const score =
      repScore * 1.5 -
      likeBoost * 2 -
      semanticGoalBoost * 1.5 +
      dislikePenalty * 3;

    if (score < bestScore) {
      bestScore = score;
      best = skill;
    }
  }

  return best?.id;
}

/* ============================
   ADAPTIVE STORY HINTS
============================ */

export async function getAdaptiveStoryHint(): Promise<AdaptiveStoryHint> {
  const [skills, suggestedSkillId, subjectLikes, subjectDislikes, moodLikes, goalLikes] =
    await Promise.all([
      loadSkills(),
      suggestNextSkillId(),
      loadMap(SUBJECT_LIKES_KEY),
      loadMap(SUBJECT_DISLIKES_KEY),
      loadMap(MOOD_LIKES_KEY),
      loadMap(GOAL_LIKES_KEY),
    ]);

  const suggestedSkill =
    skills.find((skill) => normalizeKey(skill.id) === normalizeKey(suggestedSkillId)) || undefined;

  const likedSubjects = uniqueTopKeys(subjectLikes, 3);
  const avoidedSubjects = uniqueTopKeys(subjectDislikes, 3);
  const preferredMoods = uniqueTopKeys(moodLikes, 3);
  const preferredGoals = uniqueTopKeys(goalLikes, 3);

  let nextHint = "Keep the next story close to what the child responds to best.";

  if (likedSubjects.length && preferredGoals.length) {
    nextHint = `Lean toward ${joinPretty(likedSubjects)} stories that support ${joinPretty(
      preferredGoals
    )}.`;
  } else if (likedSubjects.length) {
    nextHint = `Lean toward ${joinPretty(likedSubjects)} in the next story.`;
  } else if (preferredGoals.length) {
    nextHint = `Lean toward stories that support ${joinPretty(preferredGoals)}.`;
  } else if (preferredMoods.length) {
    nextHint = `Lean toward a ${joinPretty(preferredMoods).toLowerCase()} mood next.`;
  } else if (avoidedSubjects.length) {
    nextHint = `Use fewer ${joinPretty(avoidedSubjects).toLowerCase()} stories next time.`;
  } else if (suggestedSkill?.name) {
    nextHint = `A good next step is ${suggestedSkill.name}.`;
  }

  return {
    suggestedSkillId: suggestedSkill?.id,
    suggestedSkillName: suggestedSkill?.name,
    likedSubjects,
    avoidedSubjects,
    preferredMoods,
    preferredGoals,
    nextHint,
  };
}