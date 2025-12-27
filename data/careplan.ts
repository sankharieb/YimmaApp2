// data/careplan.ts
import AsyncStorage from "@react-native-async-storage/async-storage";

export type CareStep = {
  id: string;
  text: string;
  prompt?: string;          // what the coach says
  successCriteria?: string; // how we know it worked
  durationSec?: number;     // suggested timebox
};

export type CareGoal = {
  id: string;
  title: string;
  area: "ADL" | "Communication" | "Social" | "Regulation" | "Academics" | "Community";
  priority: 1 | 2 | 3; // 1=High
  notes?: string;
  steps: CareStep[];
  active: boolean;
};

export type CarePlan = {
  version: number;
  goals: CareGoal[];
  updatedAt: number;
};

const KEY = "yimma.careplan.v1";

const seedPlan: CarePlan = {
  version: 1,
  updatedAt: Date.now(),
  goals: [
    {
      id: "morning-routine",
      title: "Morning Routine",
      area: "ADL",
      priority: 1,
      notes: "Independence in hygiene and dressing",
      active: true,
      steps: [
        { id: "brush", text: "Brush teeth", prompt: "Letâ€™s brush for 2 minutes", successCriteria: "Teeth brushed", durationSec: 120 },
        { id: "wash", text: "Wash face", prompt: "Use gentle soap", successCriteria: "Face washed", durationSec: 60 },
        { id: "dress", text: "Get dressed", prompt: "Pick your outfit", successCriteria: "Clothes on", durationSec: 180 },
      ],
    },
  ],
};

export async function loadCarePlan(): Promise<CarePlan> {
  try {
    const raw = await AsyncStorage.getItem(KEY);
    if (!raw) return seedPlan;
    const parsed = JSON.parse(raw) as CarePlan;
    return parsed;
  } catch {
    return seedPlan;
  }
}

export async function saveCarePlan(plan: CarePlan): Promise<void> {
  const next = { ...plan, updatedAt: Date.now() };
  await AsyncStorage.setItem(KEY, JSON.stringify(next));
}

export async function upsertGoal(goal: CareGoal): Promise<CarePlan> {
  const plan = await loadCarePlan();
  const idx = plan.goals.findIndex((g) => g.id === goal.id);
  if (idx >= 0) plan.goals[idx] = goal;
  else plan.goals.push(goal);
  await saveCarePlan(plan);
  return plan;
}

export async function removeGoal(goalId: string): Promise<CarePlan> {
  const plan = await loadCarePlan();
  const next = { ...plan, goals: plan.goals.filter((g) => g.id !== goalId) };
  await saveCarePlan(next);
  return next;
}

export function newGoalTemplate(): CareGoal {
  return {
    id: `goal_${Date.now()}`,
    title: "New Goal",
    area: "ADL",
    priority: 2,
    notes: "",
    active: true,
    steps: [{ id: `step_${Date.now()}`, text: "Describe the first step", prompt: "", successCriteria: "", durationSec: 60 }],
  };
}






