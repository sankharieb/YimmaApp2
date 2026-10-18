"use strict";

function generateContinuityPlan(performanceBlueprint, context) {
  const sceneIds = performanceBlueprint.sceneOrder.map((entry) => entry.sceneId);
  const commonFocusObjects = new Set(
    context.compositionPlans.flatMap((plan) => [plan.primaryFocus, ...plan.objectEmphasis]).filter(Boolean)
  );

  return {
    environmentContinuity: [
      "Keep the same educational environment across consecutive scenes unless a scene purpose explicitly changes it.",
    ],
    objectContinuity: [
      `Preserve the target objects across the lesson flow: ${[...commonFocusObjects].join(", ") || "yimma_action"}.`,
    ],
    yimmaScreenPositionContinuity: [
      "Keep Yimma in a stable supporting position when the same object remains the focus.",
    ],
    cameraContinuity: [
      "Maintain eye-level, low-motion camera language across adjacent scenes.",
    ],
    lessonFlowContinuity: [
      `Follow the declared performance scene order without skipping instructional beats: ${sceneIds.join(" -> ")}.`,
    ],
    reason: [
      "Continuity reinforces comprehension by keeping the visual language predictable across scenes.",
    ],
  };
}

module.exports = {
  generateContinuityPlan,
};
