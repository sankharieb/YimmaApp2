"use strict";
const { getPresentationScenePlans } = require("../instructional-models/yimmaLedTeachingEpisode");

function clamp(value, min, max) {
  return Math.max(min, Math.min(max, value));
}

function deriveTempo(context) {
  const transitionTolerance = context.developmentSnapshot.engagementProfile?.transitionTolerance || "medium";
  if (transitionTolerance === "low") {
    return "slow";
  }
  if (transitionTolerance === "high") {
    return "moderate";
  }
  return "moderate";
}

function defineTimingPlan(context) {
  const presentationScenes = getPresentationScenePlans(context.lessonBlueprint);
  const sceneCount = Math.max(1, presentationScenes.length);
  const totalEstimatedDurationSeconds = Math.max(
    60,
    Math.round((context.lessonBlueprint.lessonStructure?.estimatedDurationMinutes || 5) * 60)
  );
  const preferredMinutes = context.developmentSnapshot.engagementProfile?.preferredLessonLengthMinutes || 6;
  const waitTolerance =
    context.developmentSnapshot.engagementProfile?.transitionTolerance === "low"
      ? 6
      : context.developmentSnapshot.engagementProfile?.transitionTolerance === "high"
        ? 3
        : 4;
  const estimatedSceneDuration = clamp(Math.round(totalEstimatedDurationSeconds / sceneCount), 12, 90);
  const transitionTiming = deriveTempo(context) === "slow" ? 3 : 2;
  const repeatLimit = preferredMinutes <= 5 ? 1 : 2;

  const perSceneTiming = presentationScenes.map((scene) => ({
    sceneId: scene.sceneId,
    estimatedDurationSeconds: estimatedSceneDuration,
    waitTimeSeconds: waitTolerance,
    transitionDelaySeconds: transitionTiming,
    repeatLimit,
  }));

  return {
    estimatedSceneDuration,
    waitTime: waitTolerance,
    repeatLimit,
    transitionTiming,
    totalEstimatedDurationSeconds,
    perSceneTiming,
    pacingProfile: {
      tempo: deriveTempo(context),
      attentionProtection: [
        `Keep each scene within about ${estimatedSceneDuration} seconds of focused work.`,
        "Insert predictable pauses so the learner can process before the next demand.",
      ],
      overloadAvoidance: [
        "Limit repeated prompting within the same scene.",
        "Slow transitions if engagement or regulation begins to drop.",
      ],
    },
  };
}

module.exports = {
  defineTimingPlan,
};
