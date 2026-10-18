"use strict";

function generateSensorySafetyPlan(developmentSnapshot, context) {
  const sensoryTolerance = String(developmentSnapshot.sensoryProfile?.sensoryLoadTolerance || "medium").toLowerCase();
  const triggers = (developmentSnapshot.sensoryProfile?.commonTriggers || []).map((entry) => String(entry).toLowerCase());
  const visualAttention = String(developmentSnapshot.attentionEstimate?.level || "moderate").toLowerCase();

  let contrastLevel = "medium";
  let motionDensity = "medium";
  let backgroundComplexity = context.compositionPlan.backgroundComplexity;
  let cameraMotionLimit = "gentle";
  let transitionIntensity = "medium";
  let simultaneousStimuliLimit = 3;
  const reason = ["Sensory safety limits keep the teaching moment clear and regulation-friendly."];

  if (sensoryTolerance === "low") {
    contrastLevel = "low";
    motionDensity = "low";
    backgroundComplexity = "low";
    cameraMotionLimit = "static_or_gentle_only";
    transitionIntensity = "low";
    simultaneousStimuliLimit = 2;
    reason.push("Lower sensory tolerance reduces contrast, clutter, and motion density.");
  }

  if (triggers.some((entry) => entry.includes("noise") || entry.includes("transition"))) {
    transitionIntensity = "low";
    reason.push("Known transition or startle triggers keep transition intensity gentle.");
  }

  if (visualAttention === "low" || visualAttention === "very_low") {
    simultaneousStimuliLimit = Math.min(simultaneousStimuliLimit, 2);
    backgroundComplexity = "low";
    reason.push("Attention fragility reduces simultaneous stimuli.");
  }

  return {
    sensorySafetyPlanId: `${context.scenePerformance.sceneId}_sensory`,
    sceneId: context.scenePerformance.sceneId,
    contrastLevel,
    motionDensity,
    backgroundComplexity,
    cameraMotionLimit,
    transitionIntensity,
    simultaneousStimuliLimit,
    reason,
  };
}

module.exports = {
  generateSensorySafetyPlan,
};
