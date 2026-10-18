"use strict";

function generatePosePlan(context) {
  const gestureId = context.gesturePlan.gestureId;
  let poseId = "idle_open";

  if (gestureId === "point_left" || gestureId === "point_right" || gestureId === "invite") {
    poseId = "pointing_support";
  } else if (gestureId === "demonstrate") {
    poseId = "demonstration_focus";
  } else if (gestureId === "listen" || gestureId === "listening" || gestureId === "thinking") {
    poseId = "listening_grounded";
  } else if (gestureId === "celebrate" || gestureId === "thumbs_up" || gestureId === "wave") {
    poseId = "celebration_bounded";
  }

  const definition = context.characterBibleLoader.getPoseDefinition(poseId);
  const orientation = context.gesturePlan.gestureId === "point_left"
    ? "left_focus"
    : context.gesturePlan.gestureId === "point_right"
      ? "right_focus"
      : definition.bodyOrientation;

  return {
    sceneId: context.sceneDirection.sceneId,
    poseId,
    orientation,
    bodyLanguage: definition.stanceStyle,
    durationMs: context.sceneTiming.durationMs,
    reason: [
      `Selected ${poseId} because it supports the canonical gesture ${context.gesturePlan.gestureId}.`,
      "Pose stays asset-independent and preserves target visibility.",
    ],
  };
}

module.exports = {
  generatePosePlan,
};
