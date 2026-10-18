"use strict";

function generateAttentionGuidance(scenePerformance, context) {
  const purpose = String(scenePerformance.purpose || "").toLowerCase();
  const targetObject = context.compositionPlan.instructionalDemonstration?.attentionTarget ||
    context.compositionPlan.primaryFocus;
  const guidanceMethod = ["gaze_direction", "object_placement"];
  const objectEmphasis = context.compositionPlan.objectEmphasis.slice();
  const motionPriority = purpose.includes("celebrate") ? "secondary" : "primary";
  let pauseBeforeResponse = context.sceneTiming.waitTime;
  const reason = [
    "Guide attention gently through Yimma's orientation and object placement before using stronger emphasis.",
  ];

  if (purpose.includes("find") || purpose.includes("identify")) {
    guidanceMethod.push("pause", "simplification");
    pauseBeforeResponse += 1;
    reason.push("Object finding scenes include a recognition pause so the learner can locate the target calmly.");
  } else if (purpose.includes("brush") || purpose.includes("model")) {
    guidanceMethod.push("motion_emphasis");
    reason.push("Action scenes use motion priority to clarify the modeled action path.");
  } else if (purpose.includes("celebrate")) {
    guidanceMethod.push("pause");
    reason.push("Celebration scenes keep guidance gentle so success feels warm, not overwhelming.");
  }

  return {
    attentionGuidancePlanId: `${scenePerformance.sceneId}_attention`,
    sceneId: scenePerformance.sceneId,
    attentionTarget: targetObject,
    guidanceMethod,
    objectEmphasis,
    pauseBeforeResponse,
    motionPriority,
    reason,
  };
}

module.exports = {
  generateAttentionGuidance,
};
