"use strict";

function generateGazePlan(context) {
  const primaryTarget = context.attentionPlan.attentionTarget;
  const reducedEyeContact = String(context.developmentSnapshot.sensoryProfile?.sensoryLoadTolerance || "medium").toLowerCase() === "low";
  const eyeContactTiming = reducedEyeContact ? 400 : 900;
  const objectFocusTiming = Math.max(1200, context.attentionPlan.pauseBeforeResponse * 1000);
  const attentionShift = primaryTarget === "yimma_action" ? "stay_on_action_path" : "yimma_to_object";

  return {
    sceneId: context.sceneDirection.sceneId,
    gazeTarget: primaryTarget,
    eyeContactTiming,
    objectFocusTiming,
    attentionShift,
    acknowledgmentBehavior: reducedEyeContact ? "brief_soft_acknowledgment" : "warm_brief_acknowledgment",
    reason: [
      "Gaze uses the scene's attention target first so Yimma guides learner focus safely.",
      "Eye contact remains brief and bounded for accessibility.",
    ],
  };
}

module.exports = {
  generateGazePlan,
};
