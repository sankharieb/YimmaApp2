// ai/policy.ts
// Minimal policy explainer: turns engine signals into short, parent-friendly reasons.

import type { NextBestAction } from "./engine";

export type Why = { short: string; long?: string };

export function explain(action: NextBestAction, signals: any): Why {
  if (action.title.startsWith("Try 1-step")) {
    return {
      short: "Low-mood window — keep it simple.",
      long: "Recent emotions suggest stress. 1-step requests reduce overload and build reliable communication.",
    };
  }

  if (action.title.startsWith("Morning win")) {
    return {
      short: "Calm mornings build habit strength.",
      long: "When mornings are calmer, practicing self-care creates consistent routines that generalize.",
    };
  }

  if (action.title.startsWith("Catch up")) {
    return {
      short: "Behind weekly plan.",
      long: "Short reps protect momentum and keep expectations predictable for the child.",
    };
  }

  if (action.title.startsWith("Pick a 2-minute win")) {
    return {
      short: "Low engagement this week.",
      long: "Quick success first; momentum beats intensity for sustained growth.",
    };
  }

  if (action.title.startsWith("Toward goal")) {
    return {
      short: "Aligns with caregiver’s top goal.",
    };
  }

  return { short: "Personalized by Yimma’s on-device signals." };
}
