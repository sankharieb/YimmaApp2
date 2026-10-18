"use strict";

function createScenePlan(input = {}) {
  return {
    sceneId: input.sceneId,
    sequence: input.sequence,
    purpose: input.purpose,
    instruction: input.instruction,
    narration: input.narration,
    caption: input.caption,
    durationMs: input.durationMs,
    transitionIn: input.transitionIn || "gentle_fade",
    transitionOut: input.transitionOut || "gentle_fade",
    reinforcement: input.reinforcement || null,
    emotionalTone: input.emotionalTone || "calm_supportive",
    sensoryIntensity: input.sensoryIntensity || "low",
    repetition: input.repetition || "standard",
    learnerAdaptations: input.learnerAdaptations || [],
    assetRequests: {
      environment: input.environment || null,
      pose: input.pose || null,
      expression: input.expression || null,
      object: input.object || null,
      companion: input.companion || null,
    },
  };
}

module.exports = {
  createScenePlan,
};
