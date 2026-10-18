"use strict";

function inferObjectTarget(scenePerformance) {
  const text = `${scenePerformance.purpose} ${scenePerformance.learningObjective} ${scenePerformance.educationalIntent}`.toLowerCase();
  if (String(scenePerformance.purpose || "").toLowerCase().includes("check mirror")) {
    return "mirror";
  }
  if (text.includes("hairbrush") || text.includes("brush")) {
    return "hairbrush";
  }
  if (text.includes("mirror")) {
    return "mirror";
  }
  return "yimma_action";
}

function generateCompositionPlan(scenePerformance, context) {
  const instructionalDemonstration = scenePerformance.instructionalDemonstration
    ? JSON.parse(JSON.stringify(scenePerformance.instructionalDemonstration))
    : null;
  const targetObject = instructionalDemonstration?.compositionTarget || inferObjectTarget(scenePerformance);
  const yimmaLed = instructionalDemonstration?.episodeModel === "yimma_led";
  const sensoryTolerance = String(context.developmentSnapshot.sensoryProfile?.sensoryLoadTolerance || "medium").toLowerCase();
  const attentionEstimate = String(context.developmentSnapshot.attentionEstimate?.level || "moderate").toLowerCase();
  const purpose = String(scenePerformance.purpose || "").toLowerCase();

  const primaryFocus = targetObject;
  const secondaryFocus = instructionalDemonstration
    ? yimmaLed
      ? ["yimma", ...(instructionalDemonstration.objectRelationships.hairbrush.visible ? ["hairbrush"] : []), ...(instructionalDemonstration.objectRelationships.mirror.attentionRequired ? ["mirror"] : [])]
      : ["yimma", "helper", ...(instructionalDemonstration.objectRelationships.hairbrush.active ? ["hairbrush"] : [])]
    : targetObject === "yimma_action" ? ["environment_anchor"] : ["yimma"];
  const visualHierarchy = [primaryFocus, ...secondaryFocus];
  const objectEmphasis = instructionalDemonstration
    ? [...instructionalDemonstration.activeInstructionalObjects]
    : targetObject === "yimma_action" ? [] : [targetObject];
  const backgroundComplexity = sensoryTolerance === "low" || attentionEstimate === "low" ? "low" : "medium";
  const yimmaPlacement = instructionalDemonstration || targetObject === "hairbrush" || targetObject === "mirror"
    ? "left_supporting_focus"
    : "center_supporting_focus";
  const negativeSpace = instructionalDemonstration
    ? yimmaLed ? "reserve_open_space_around_yimma_teaching_action" : "reserve_open_space_around_instructor_and_helper_action"
    : targetObject === "hairbrush" ? "reserve_open_space_around_target_object" : "reserve_open_space_around_action_path";
  const reason = [
    "Keep one dominant educational target so the learner knows what to notice first.",
    "Place Yimma so attention guidance supports the target object instead of blocking it.",
  ];

  if (purpose.includes("celebrate")) {
    reason.push("Completion composition can widen the visual hierarchy while keeping clutter controlled.");
  }
  if (backgroundComplexity === "low") {
    reason.push("Reduced background complexity supports sensory safety and learner attention.");
  }
  if (instructionalDemonstration) {
    reason.push(yimmaLed
      ? `Keep Yimma as the only teaching character and demonstrator for ${scenePerformance.purpose}.`
      : `Keep Yimma in the instructor role and the helper in the demonstrator role for ${scenePerformance.purpose}.`);
  }

  return {
    compositionPlanId: `${scenePerformance.sceneId}_composition`,
    sceneId: scenePerformance.sceneId,
    primaryFocus,
    secondaryFocus,
    visualHierarchy,
    backgroundComplexity,
    objectEmphasis,
    yimmaPlacement,
    negativeSpace,
    instructionalDemonstration,
    reason,
  };
}

module.exports = {
  generateCompositionPlan,
};
