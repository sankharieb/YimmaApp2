"use strict";

function generatePacingPlan(scenePerformance, developmentSnapshot, runtimeContext = null) {
  const transitionTolerance = String(developmentSnapshot.engagementProfile?.transitionTolerance || "medium").toLowerCase();
  const runtimeEngagement = String(runtimeContext?.engagementEstimate || "").toLowerCase();
  const runtimeFrustration = String(runtimeContext?.frustrationEstimate || "").toLowerCase();
  const sensoryTolerance = String(developmentSnapshot.sensoryProfile?.sensoryLoadTolerance || "medium").toLowerCase();

  let tempo = "moderate";
  let pauseDuration = Number(scenePerformance.timing?.waitTime || 3);
  let transitionSpeed = "moderate";
  let emphasisDuration = Math.max(2, Number(scenePerformance.timing?.estimatedDuration || 6) / 2);
  let motionIntensity = "medium";
  const reason = ["Use predictable pacing so the learner has enough time to notice, process, and respond."];

  if (runtimeEngagement === "low" || runtimeEngagement === "very_low") {
    tempo = "slow";
    pauseDuration += 2;
    emphasisDuration += 1;
    reason.push("Lower engagement slows the scene and lengthens recognition pauses.");
  }

  if (runtimeFrustration === "high" || runtimeFrustration === "critical") {
    tempo = "slow";
    motionIntensity = "low";
    transitionSpeed = "slow";
    reason.push("Higher frustration reduces motion intensity and transition speed.");
  }

  if (sensoryTolerance === "low" || transitionTolerance === "low") {
    motionIntensity = "low";
    transitionSpeed = "slow";
    reason.push("Sensory and transition sensitivity reduce transition intensity.");
  } else if (transitionTolerance === "high" && runtimeFrustration === "none") {
    transitionSpeed = "moderate";
  }

  return {
    pacingPlanId: `${scenePerformance.sceneId}_pacing`,
    sceneId: scenePerformance.sceneId,
    tempo,
    pauseDuration,
    transitionSpeed,
    emphasisDuration,
    motionIntensity,
    reason,
  };
}

module.exports = {
  generatePacingPlan,
};
