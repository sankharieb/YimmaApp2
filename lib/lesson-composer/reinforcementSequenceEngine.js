"use strict";

function generateReinforcementSequence(sequence) {
  const byScene = {};
  const items = [];

  for (const scene of sequence) {
    const reinforcement =
      scene.stageId === "child_practice" || scene.stageId === "reinforcement_review"
        ? {
            type: "calm_social_reinforcement",
            timing: scene.stageId === "child_practice" ? "after_meaningful_attempt" : "lesson_completion",
            description:
              scene.stageId === "child_practice"
                ? "Acknowledge the child's attempt immediately with calm praise."
                : "Celebrate completion with calm praise and mirror review.",
          }
        : {
            type: "predictable_confirmation",
            timing: "after_attention_shift",
            description: "Use short, calm confirmation so the child knows the step was noticed.",
          };

    byScene[scene.stageId] = reinforcement;
    items.push({
      sceneId: scene.stageId,
      ...reinforcement,
    });
  }

  return {
    sequence: items,
    byScene,
  };
}

module.exports = {
  generateReinforcementSequence,
};
