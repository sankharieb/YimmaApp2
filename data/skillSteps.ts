// data/skillSteps.ts
// Structured step plans used by Task Analysis. Each step can have:
// - image: optional visual hint (emoji string like "ðŸª¥" OR a key referencing a local image)
// - durationSec: optional countdown per step
// - hint: caregiver tip shown under the step
// - reinforcement: positive phrases we can sample after completion

export type Step = {
  id: string;
  text: string;
  hint?: string;
  durationSec?: number;     // countdown suggestion for this step
  image?: string;           // emoji like "ðŸª¥" or an asset key like "toothbrush"
};

export type SkillPreset = {
  title: string;
  steps: Step[];
  reinforcement?: string[];
};

// If you later drop PNGs into assets/images (e.g., toothbrush.png, shoes.png, lunchbox.png),
// you can map them by key in app/skill/[id].tsx and display them automatically.

export const SKILL_STEPS: Record<string, SkillPreset> = {
  // ------------------------------
  // Brush Teeth
  // ------------------------------
  "brush-teeth": {
    title: "Brush Teeth",
    reinforcement: [
      "Sparkly clean! âœ¨",
      "Awesome brushing! ðŸª¥",
      "Great job taking care of your teeth! ðŸ˜",
    ],
    steps: [
      { id: "wet-brush", text: "Wet the toothbrush", image: "ðŸª¥", durationSec: 5, hint: "Quick splash" },
      { id: "add-paste", text: "Add a pea-sized toothpaste", image: "ðŸ«›", durationSec: 5, hint: "Small amount is enough" },
      { id: "brush-top", text: "Brush top teeth", image: "toothbrush", durationSec: 30, hint: "Small circles" },
      { id: "brush-bottom", text: "Brush bottom teeth", image: "toothbrush", durationSec: 30, hint: "Gentle pressure" },
      { id: "tongue", text: "Brush tongue (lightly)", image: "ðŸ‘…", durationSec: 10 },
      { id: "rinse", text: "Rinse mouth and toothbrush", image: "ðŸš°", durationSec: 10 },
    ],
  },

  // ------------------------------
  // Tie Shoes
  // ------------------------------
  "tie-shoes": {
    title: "Tie Shoes",
    reinforcement: [
      "Loops and bowsâ€”nice work! ðŸ‘Ÿ",
      "You did it! ðŸŽ‰",
      "That knot looks great! ðŸª¢",
    ],
    steps: [
      { id: "sit", text: "Sit down and hold the laces", image: "ðŸ‘Ÿ" },
      { id: "cross", text: "Cross the laces and pull tight", image: "ðŸª¢", durationSec: 10 },
      { id: "loop1", text: "Make a loop with the left lace", image: "ðŸ‘Œ", durationSec: 10 },
      { id: "wrap", text: "Wrap the right lace around the loop", image: "ðŸ”", durationSec: 10 },
      { id: "pull", text: "Pull through and make a bow", image: "ðŸŽ€", durationSec: 10 },
    ],
  },

  // ------------------------------
  // Pack Backpack
  // ------------------------------
  "pack-backpack": {
    title: "Pack Backpack",
    reinforcement: [
      "You're ready for the day! ðŸŽ’",
      "So organizedâ€”great job! âœ…",
      "Packed like a pro! ðŸ’ª",
    ],
    steps: [
      { id: "books", text: "Put in books/folders", image: "ðŸ“š", durationSec: 15 },
      { id: "lunch", text: "Add lunch box or snack", image: "ðŸ¥ª", durationSec: 10 },
      { id: "water", text: "Fill and pack water bottle", image: "ðŸš°", durationSec: 10 },
      { id: "zip", text: "Zip up and place by door", image: "ðŸŽ’", durationSec: 5 },
    ],
  },
};






