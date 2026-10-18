"use strict";

function generateSpeechBehavior(context) {
  const communicationNeeds = context.developmentSnapshot.communicationProfile?.receptiveSupportNeeds || [];
  const pacingMode = communicationNeeds.includes("step_by_step_guidance") ? "slow" : "moderate";
  const sentenceLength = communicationNeeds.includes("visual_modeling") ? "short" : "short";
  const pauseBeforeSpeech = context.attentionPlan.pauseBeforeResponse * 1000;
  const pauseAfterSpeech = pacingMode === "slow" ? 1400 : 900;
  const encouragementStyle = context.sceneDirection.cinematicIntent.toLowerCase().includes("celebrat")
    ? "specific_calm_praise"
    : "warm_specific_support";
  const questionStyle = "single_clear_prompt";
  const silenceBehavior = "supportive_wait";
  const speechIntent = context.sceneDirection.cinematicIntent.toLowerCase().includes("celebrat")
    ? "celebrate"
    : context.gesturePlan.gestureId === "demonstrate"
      ? "model"
      : "guide";

  return {
    sceneId: context.sceneDirection.sceneId,
    speechIntent,
    speechPacing: pacingMode,
    sentenceLength,
    pauseBeforeSpeech,
    pauseAfterSpeech,
    encouragementStyle,
    questionStyle,
    silenceBehavior,
    reason: [
      "Speech behavior stays calm, predictable, and one-step-at-a-time.",
      "This engine defines delivery only and does not generate dialogue text.",
    ],
  };
}

module.exports = {
  generateSpeechBehavior,
};
