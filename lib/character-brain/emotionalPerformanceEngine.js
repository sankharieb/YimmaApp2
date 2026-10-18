"use strict";

function inferTargetEmotion(context) {
  const cinematicIntent = context.sceneDirection.cinematicIntent.toLowerCase();
  const frustration = String(context.runtimeContext?.frustrationEstimate || "").toLowerCase();

  if (cinematicIntent.includes("celebrat")) {
    return "celebrating";
  }
  if (frustration === "high" || frustration === "critical") {
    return "concerned";
  }
  if (cinematicIntent.includes("wait") || cinematicIntent.includes("pause")) {
    return "waiting";
  }
  if (context.gesturePlan.gestureId === "demonstrate") {
    return "thinking";
  }
  return "encouraging";
}

function generateEmotionalPerformance(context) {
  const startingEmotion = "neutral";
  const targetEmotion = inferTargetEmotion(context);
  const targetDefinition = context.characterBibleLoader.getEmotionDefinition(targetEmotion);
  const sensoryTolerance = String(context.developmentSnapshot.sensoryProfile?.sensoryLoadTolerance || "medium").toLowerCase();
  let intensity = targetDefinition.intensityLimit === "medium" && sensoryTolerance !== "low" ? "medium" : "low";
  const transitionStyle = intensity === "medium" ? "gentle_rise" : "soft_settle";
  const durationMs = Math.max(1000, Math.round(context.sceneTiming.durationMs * 0.8));

  return {
    sceneId: context.sceneDirection.sceneId,
    startingEmotion,
    targetEmotion,
    transitionStyle,
    intensity,
    durationMs,
    reason: [
      `Emotional performance moves from ${startingEmotion} to ${targetEmotion} to reinforce the scene's educational meaning.`,
      "Intensity remains bounded by Character Bible and sensory constraints.",
    ],
  };
}

module.exports = {
  generateEmotionalPerformance,
};
