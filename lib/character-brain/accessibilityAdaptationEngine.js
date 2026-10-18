"use strict";

function generateAccessibilityAdjustments(context) {
  const sensoryTolerance = String(context.developmentSnapshot.sensoryProfile?.sensoryLoadTolerance || "medium").toLowerCase();
  const attentionLevel = String(context.runtimeContext?.engagementEstimate || context.developmentSnapshot.attentionEstimate?.level || "moderate").toLowerCase();
  const processingSupport = context.developmentSnapshot.communicationProfile?.preferredPromptStyles || [];

  let motionAdjustment = "maintain";
  let expressionIntensityAdjustment = "maintain";
  let speechPacingAdjustment = "maintain";
  let gestureSpeedAdjustment = "maintain";
  const reason = ["Accessibility adjustments reduce performance intensity before identity ever changes."];

  if (sensoryTolerance === "low") {
    motionAdjustment = "reduce";
    expressionIntensityAdjustment = "soften";
    gestureSpeedAdjustment = "slow";
    reason.push("Low sensory tolerance reduces motion and expressive intensity.");
  }

  if (attentionLevel === "low" || attentionLevel === "very_low") {
    speechPacingAdjustment = "slow";
    gestureSpeedAdjustment = "slow";
    reason.push("Lower engagement increases processing time and slows gesture delivery.");
  }

  if (processingSupport.includes("step_by_step_guidance")) {
    speechPacingAdjustment = "slow";
    reason.push("Step-by-step communication support lengthens pauses and keeps delivery predictable.");
  }

  return {
    sceneId: context.sceneDirection.sceneId,
    motionAdjustment,
    expressionIntensityAdjustment,
    speechPacingAdjustment,
    gestureSpeedAdjustment,
    reason,
  };
}

module.exports = {
  generateAccessibilityAdjustments,
};
