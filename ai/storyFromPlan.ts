// ai/storyFromPlan.ts
import type { PlanItem } from "./contentPlanner";

export type GeneratedStory = {
  id: string;
  title: string;
  story: string;
  createdAt: number;
  source: "careplan";
  goalId: string;
};

function hook(title: string) {
  return `🎵 ${title}, ${title} — we can do it today!\nStep by step, nice and slow — hip hip hooray! 🎵`;
}

function chorus(title: string) {
  return `🎶 ${title} — we’re getting stronger, yes we are! 🎶`;
}

export function generateMusicalStory(plan: PlanItem): GeneratedStory {
  const createdAt = Date.now();
  const id = `goal_${plan.goalId}_${createdAt}`;

  const lines: string[] = [];
  lines.push(hook(plan.title));
  lines.push("");

  const steps = plan.steps.slice(0, 6);

  if (!steps.length) {
    lines.push(`Today’s plan is: ${plan.title}.`);
    lines.push(`Let’s do one tiny step, then another.`);
    lines.push(chorus(plan.title));
  } else {
    steps.forEach((s, i) => {
      const n = i + 1;
      lines.push(`Verse ${n}:`);
      lines.push(`⭐ ${s.text}`);
      if (s.prompt) lines.push(`Coach says: “${s.prompt}”`);
      lines.push(chorus(plan.title));
      lines.push("");
    });
  }

  lines.push("Ending:");
  lines.push(`✨ All done! High five! We did: ${plan.title}! ✨`);

  return {
    id,
    title: `${plan.title} — Song Story`,
    story: lines.join("\n"),
    createdAt,
    source: "careplan",
    goalId: plan.goalId,
  };
}
