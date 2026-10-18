"use strict";

function generateLearnerParticipationPlan(sequence) {
  const byScene = {};

  for (const scene of sequence) {
    if (scene.stageId === "child_practice") {
      byScene[scene.stageId] = {
        supportLevel: "guided_practice",
        participationGoal: "Child attempts the downward brushing motion.",
        successMarkers: ["touches hair with brush", "brush moves down", "stays regulated"],
      };
      continue;
    }

    byScene[scene.stageId] = {
      supportLevel: "watch_and_notice",
      participationGoal:
        scene.stageId === "identify_brush"
          ? "Child notices the correct object."
          : "Child stays engaged with the modeled lesson step.",
      successMarkers: ["looks toward target", "remains available for next step"],
    };
  }

  return {
    summary: "Begin with observation, then shift to supported participation when the child is ready.",
    participationProgression: sequence.map((scene) => ({
      sceneId: scene.stageId,
      supportLevel: byScene[scene.stageId].supportLevel,
      participationGoal: byScene[scene.stageId].participationGoal,
    })),
    byScene,
  };
}

module.exports = {
  generateLearnerParticipationPlan,
};
