"use strict";

const { MEDIA_TYPES } = require("./types");

function sumSceneDuration(scenePerformances) {
  return scenePerformances.reduce((total, scene) => total + Number(scene.timing?.durationMs || 0), 0);
}

function selectMediaType(directionBlueprint, characterPerformance, runtimeConstraints = {}) {
  const sceneCount = characterPerformance.scenePerformances.length;
  const totalDurationMs = sumSceneDuration(characterPerformance.scenePerformances);
  const requiresNarration = runtimeConstraints.requireNarration === true;
  const requiresCaptions = runtimeConstraints.requireCaptions === true;
  const forceMediaType = runtimeConstraints.forceMediaType || null;

  if (forceMediaType) {
    return {
      mediaType: forceMediaType,
      reason: [`Forced by runtime constraint: ${forceMediaType}`],
      metrics: { sceneCount, totalDurationMs },
    };
  }

  if (requiresNarration && requiresCaptions) {
    return {
      mediaType: MEDIA_TYPES.MULTIMODAL,
      reason: ["Narration and captions are both explicitly required."],
      metrics: { sceneCount, totalDurationMs },
    };
  }

  if (sceneCount <= 1 && totalDurationMs <= 8000) {
    return {
      mediaType: MEDIA_TYPES.STATIC_IMAGE,
      reason: ["Single short instructional moment can be taught with one stable frame."],
      metrics: { sceneCount, totalDurationMs },
    };
  }

  if (sceneCount <= 3 && totalDurationMs <= 18000) {
    return {
      mediaType: MEDIA_TYPES.IMAGE_SEQUENCE,
      reason: ["A few ordered frames are enough to show the teaching sequence without continuous motion."],
      metrics: { sceneCount, totalDurationMs },
    };
  }

  if (sceneCount <= 10 && totalDurationMs <= 90000) {
    return {
      mediaType: MEDIA_TYPES.SHORT_ANIMATION,
      reason: ["The lesson depends on visible modeled movement, but the safer simpler output is still short animation."],
      metrics: { sceneCount, totalDurationMs },
    };
  }

  return {
    mediaType: MEDIA_TYPES.VIDEO,
    reason: ["The lesson length and temporal continuity exceed short-animation safety thresholds."],
    metrics: { sceneCount, totalDurationMs },
  };
}

module.exports = {
  selectMediaType,
};
