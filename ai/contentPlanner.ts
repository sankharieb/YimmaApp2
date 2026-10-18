// ai/contentPlanner.ts
import { loadCarePlan, type CareGoal } from "@data/careplan";

export type PlanItem = {
  goalId: string;
  title: string;
  steps: Array<{ id: string; text: string; prompt?: string }>;
  storyStyle: "musical" | "social" | "short";
  gameType: "sequence" | "timer" | "match";
  drawingPrompt: string;
};

function pickTodayGoal(goals: CareGoal[]): CareGoal | null {
  const active = goals.filter((g) => g.active);
  if (!active.length) return null;
  // priority 1 is strongest; if missing, treat as 3
  return [...active].sort((a, b) => (a.priority ?? 3) - (b.priority ?? 3))[0];
}

export async function getTodayPlan(opts?: { goalId?: string }): Promise<PlanItem | null> {
  const plan = await loadCarePlan();
  const goals = plan.goals ?? [];

  const picked =
    opts?.goalId ? goals.find((g) => g.id === opts.goalId && g.active) ?? null : pickTodayGoal(goals);

  if (!picked) return null;

  const storyStyle: PlanItem["storyStyle"] = "musical";
  const gameType: PlanItem["gameType"] = "sequence";

  return {
    goalId: picked.id,
    title: picked.title,
    steps: (picked.steps ?? []).map((s) => ({ id: s.id, text: s.text, prompt: s.prompt })),
    storyStyle,
    gameType,
    drawingPrompt: `Draw a picture about "${picked.title}". Add 3 things you see when you do it.`,
  };
}
