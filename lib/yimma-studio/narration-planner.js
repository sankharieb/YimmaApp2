"use strict";

function createStudioNarrationPlanner() {
  function planLesson(resolvedLesson) {
    return {
      lessonId: resolvedLesson.lessonId,
      scenes: resolvedLesson.scenes.map((scene) => ({
        sceneId: scene.sceneId,
        narrationPlan: {
          text: scene.narration,
          caption: scene.caption,
          voiceTone: scene.emotionalTone === "calm_supportive" ? "calm_encouraging" : "calm_neutral",
          speechRate: 0.85,
          pauseBeforeMs: 300,
          pauseAfterMs: 800,
          emphasis: scene.caption.toLowerCase().includes("slowly") ? ["slowly"] : [],
          accessibilityNotes: [
            "Use short supportive phrasing.",
            "Keep pacing predictable.",
          ],
        },
      })),
    };
  }

  return {
    planLesson,
  };
}

module.exports = {
  createStudioNarrationPlanner,
};
