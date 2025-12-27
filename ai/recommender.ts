// ai/recommender.ts
import AsyncStorage from "@react-native-async-storage/async-storage";

export type Skill = {
  id: string;
  name: string;
  area: "life" | "communication" | "sensory" | "academic" | "other";
};

// where we store the master skill list
const SKILLS_KEY = "yimma.skills.v1";
// where we store simple rep counts per skill
const REPS_KEY = "yimma.reps.v1";

type RepMap = Record<string, number>;

const DEFAULT_SKILLS: Skill[] = [
  { id: "brushing-teeth", name: "Brushing Teeth", area: "life" },
  { id: "getting-dressed", name: "Getting Dressed", area: "life" },
  { id: "grocery-store", name: "Going to the Store", area: "life" },
  { id: "asking-for-help", name: "Asking for Help", area: "communication" },
  { id: "new-food", name: "Trying a New Food", area: "life" },
];

/**
 * Load all skills, seeding defaults the first time.
 */
export async function loadSkills(): Promise<Skill[]> {
  try {
    const raw = await AsyncStorage.getItem(SKILLS_KEY);
    if (!raw) {
      // first run – seed defaults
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

/**
 * Overwrite the skills list (not used a lot yet, but handy later).
 */
export async function saveSkills(skills: Skill[]): Promise<void> {
  try {
    await AsyncStorage.setItem(SKILLS_KEY, JSON.stringify(skills));
  } catch (e) {
    console.warn("[recommender] saveSkills failed", e);
  }
}

/**
 * Load rep map. Right now we treat it as “recent practice”
 * – simple counts per skillId.
 */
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

/**
 * Log one “rep” (successful run of a task) for a skill.
 * Called from app/skill/[id].tsx when the task is marked done.
 */
export async function logRep(skillId: string): Promise<void> {
  const reps = await loadReps();
  const current = reps[skillId] ?? 0;
  const next: RepMap = { ...reps, [skillId]: current + 1 };
  await saveReps(next);
}

/**
 * Simple weekly reps summary used by Insights + Daily Brain.
 * For now it’s lifetime counts; later we can bucket by date.
 */
export async function getWeeklyReps(): Promise<RepMap> {
  const reps = await loadReps();
  return reps;
}

/**
 * Tiny helper: suggest a “next” skill – the one with the fewest reps.
 */
export async function suggestNextSkillId(): Promise<string | undefined> {
  const skills = await loadSkills();
  const reps = await loadReps();

  if (skills.length === 0) return undefined;

  let best: Skill | undefined;
  let bestScore = Number.POSITIVE_INFINITY;

  for (const s of skills) {
    const score = reps[s.id] ?? 0;
    if (score < bestScore) {
      bestScore = score;
      best = s;
    }
  }

  return best?.id;
}









