"use strict";

function inferFocusTarget(scenePerformance) {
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
  if (text.includes("toothbrush")) {
    return "toothbrush";
  }
  return "yimma_action";
}

function generateCameraPlan(scenePerformance, context) {
  const focusTarget = inferFocusTarget(scenePerformance);
  const lowTolerance = String(context.developmentSnapshot.sensoryProfile?.sensoryLoadTolerance || "").toLowerCase() === "low";
  const purpose = String(scenePerformance.purpose || "").toLowerCase();
  const cameraIntent = scenePerformance.instructionalDemonstration?.cameraIntent || null;

  let framing = "medium";
  let shotSize = "medium";
  let focusDistance = "moderate";
  let movement = lowTolerance ? "static" : "gentle_pan";
  const cameraAngle = "eye_level";
  const reason = ["Use a stable eye-level camera so the learner can process the teaching moment calmly."];

  if (cameraIntent) {
    const close = cameraIntent.includes("close");
    const celebratory = cameraIntent.includes("celebratory");
    framing = close ? "detail" : "medium";
    shotSize = close ? "close" : "medium";
    focusDistance = close ? "near" : "moderate";
    movement = "static";
    if (celebratory) focusDistance = "moderate";
    reason.push(`Use the episode beat camera intent: ${cameraIntent}.`);
  }

  if (!cameraIntent && (purpose.includes("identify") || purpose.includes("find") || focusTarget !== "yimma_action")) {
    framing = "medium";
    shotSize = "medium";
    focusDistance = "near";
    movement = "static";
    reason.push("Object recognition scenes keep both Yimma and the target object visible without rapid motion.");
  } else if (!cameraIntent && (purpose.includes("celebrate") || purpose.includes("completion"))) {
    framing = "wide";
    shotSize = "wide";
    focusDistance = "far";
    movement = "gentle_pull";
    reason.push("Completion scenes can widen slightly to show success while staying calm.");
  } else if (!cameraIntent && (purpose.includes("brush") || purpose.includes("model"))) {
    framing = "detail";
    shotSize = "close";
    focusDistance = "near";
    movement = lowTolerance ? "static" : "gentle_push";
    reason.push("Action modeling scenes move closer so the learner can clearly see the modeled action path.");
  }

  if (lowTolerance) {
    reason.push("Sensory tolerance is low, so camera movement stays minimal.");
  }

  return {
    cameraPlanId: `${scenePerformance.sceneId}_camera`,
    sceneId: scenePerformance.sceneId,
    framing,
    shotSize,
    cameraAngle,
    focusDistance,
    movement,
    reason,
  };
}

module.exports = {
  generateCameraPlan,
};
