"use strict";

const { generateCameraPlan } = require("../director-brain/cameraPlanningEngine");
const { generateCompositionPlan } = require("../director-brain/compositionEngine");
const { generateAttentionGuidance } = require("../director-brain/attentionGuidanceEngine");

const CAMERA_INTENT_BY_MOVEMENT = Object.freeze({
  static: "STATIC",
  gentle_pan: "FOLLOW_ACTION",
  gentle_push: "SLOW_PUSH_IN",
  gentle_pull: "SLOW_PULL_BACK",
});

function buildShadowVisualDirection(scene, motionPlan) {
  const scenePerformance = {
    sceneId: scene.sceneId,
    purpose: scene.purpose,
    learningObjective: scene.educationalIntent,
    educationalIntent: scene.educationalIntent,
  };
  const developmentSnapshot = {
    sensoryProfile: { sensoryLoadTolerance: "low" },
    attentionEstimate: { level: "moderate" },
  };
  const context = { developmentSnapshot, attentionEstimate: "moderate", sceneTiming: { waitTime: 2 } };
  const cameraPlan = generateCameraPlan(scenePerformance, context);
  const compositionPlan = generateCompositionPlan(scenePerformance, context);
  const attentionGuidance = generateAttentionGuidance(scenePerformance, { ...context, compositionPlan, cameraPlan });
  return {
    contractName: "ShadowProductionVisualDirection",
    schemaVersion: "1.0.0",
    producedBy: "existing_director_brain_visual_planning_engines",
    cameraPlan,
    compositionPlan,
    attentionGuidance,
    motionAttentionIntent: motionPlan.attentionIntent,
    productionBridge: {
      cameraIntent: CAMERA_INTENT_BY_MOVEMENT[cameraPlan.movement] || "STATIC",
      framing: String(cameraPlan.framing || "medium").toUpperCase(),
      educationalFocus: compositionPlan.primaryFocus,
      restrainedMotionRequired: true,
    },
  };
}

module.exports = { CAMERA_INTENT_BY_MOVEMENT, buildShadowVisualDirection };
