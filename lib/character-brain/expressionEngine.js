"use strict";

function chooseExpressionId(context) {
  const cinematicIntent = `${context.sceneDirection.cinematicIntent} ${context.sceneDirection.educationalIntent}`.toLowerCase();
  const engagement = String(context.runtimeContext?.engagementEstimate || "").toLowerCase();
  const frustration = String(context.runtimeContext?.frustrationEstimate || "").toLowerCase();

  if (cinematicIntent.includes("celebrat")) {
    return "celebration_glow";
  }
  if (frustration === "high" || frustration === "critical") {
    return "concerned_soft";
  }
  if (cinematicIntent.includes("think") || cinematicIntent.includes("reflect")) {
    return "thinking_focus";
  }
  if (engagement === "low" || engagement === "very_low") {
    return "encouraging_smile";
  }
  if (cinematicIntent.includes("wait") || cinematicIntent.includes("pause")) {
    return "waiting_calm";
  }
  return "encouraging_smile";
}

function generateExpressionPlan(context) {
  const expressionId = chooseExpressionId(context);
  const definition = context.characterBibleLoader.getExpressionDefinition(expressionId);
  const sensoryTolerance = String(context.developmentSnapshot.sensoryProfile?.sensoryLoadTolerance || "medium").toLowerCase();
  let intensity = definition.intensityLimit === "medium" ? "medium" : "low";
  if (sensoryTolerance === "low" && intensity === "medium") {
    intensity = "low";
  }
  const durationMs = Math.max(1200, context.sceneTiming.durationMs);
  const transition = intensity === "medium" ? "gentle_ease" : "soft_hold";

  return {
    sceneId: context.sceneDirection.sceneId,
    expressionId,
    intensity,
    durationMs,
    transition,
    reason: [
      `Selected ${expressionId} because it matches the scene's educational and emotional intent.`,
      "Expression intensity stays within Character Bible limits and sensory constraints.",
    ],
  };
}

module.exports = {
  generateExpressionPlan,
};
