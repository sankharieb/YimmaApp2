"use strict";

function generateSensoryAdaptations(context, sequence) {
  const tolerance = String(context.developmentSnapshot.sensoryProfile?.sensoryLoadTolerance || "medium").toLowerCase();
  const byScene = {};
  const globalAdaptations = [
    "Keep one clear visual target per scene.",
    "Use slow transitions and predictable sequencing.",
    "Avoid flashing effects, clutter, and sudden camera changes.",
  ];

  if (tolerance === "low") {
    globalAdaptations.push("Prefer static framing and shorter spoken language.");
    globalAdaptations.push("Reduce competing objects and keep celebration low stimulation.");
  }

  for (const scene of sequence) {
    const sceneConstraints = ["single_clear_action", "no_flash", "low_clutter", "predictable_order"];
    if (scene.stageId === "demonstrate_brushing_motion" || scene.stageId === "child_practice") {
      sceneConstraints.push("slow_visible_downward_motion");
    }
    if (scene.stageId === "reinforcement_review") {
      sceneConstraints.push("calm_completion_only");
    }
    byScene[scene.stageId] = sceneConstraints;
  }

  return {
    globalAdaptations,
    byScene,
  };
}

module.exports = {
  generateSensoryAdaptations,
};
