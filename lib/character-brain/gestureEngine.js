"use strict";

function chooseGestureId(context) {
  const guidance = context.attentionPlan.guidanceMethod || [];
  const target = String(context.attentionPlan.attentionTarget || "").toLowerCase();
  const cinematicIntent = context.sceneDirection.cinematicIntent.toLowerCase();

  if (cinematicIntent.includes("celebrat")) {
    return "celebrate";
  }
  if (guidance.includes("motion_emphasis")) {
    return "demonstrate";
  }
  if (guidance.includes("gaze_direction") && (target.includes("hairbrush") || target.includes("mirror"))) {
    return context.compositionPlan.yimmaPlacement.includes("left") ? "point_right" : "point_left";
  }
  if (guidance.includes("pause")) {
    return "listening";
  }
  return "open_hands";
}

function generateGesturePlan(context) {
  const gestureId = chooseGestureId(context);
  const definition = context.characterBibleLoader.getGestureDefinition(gestureId);
  const sensoryTolerance = String(context.developmentSnapshot.sensoryProfile?.sensoryLoadTolerance || "medium").toLowerCase();
  const intensity = gestureId === "celebrate" && sensoryTolerance !== "low" ? "medium" : "low";
  const durationMs = Math.max(900, Math.round(context.sceneTiming.durationMs * 0.7));

  return {
    sceneId: context.sceneDirection.sceneId,
    gestureId,
    purpose: definition.purpose,
    durationMs,
    intensity,
    reason: [
      `Selected ${gestureId} to support ${context.attentionPlan.attentionTarget} as the scene's teaching target.`,
      "Gesture remains canonical, readable, and sensory-safe.",
    ],
  };
}

module.exports = {
  generateGesturePlan,
};
