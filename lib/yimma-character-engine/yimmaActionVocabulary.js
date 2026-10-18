"use strict";

const ACTION_DEFINITIONS = Object.freeze({
  IDLE: { defaultPose: "idle", defaultExpression: "calm", motionIntent: "SUPPORTIVE_IDLE" },
  LOOK_AT_LEARNER: { defaultPose: "look_right", defaultExpression: "encouraging", motionIntent: "ATTENTION_SHIFT" },
  LOOK_AT_OBJECT: { defaultPose: "look_right", defaultExpression: "focused", motionIntent: "ATTENTION_SHIFT" },
  POINT_LEFT: { defaultPose: "point_left", defaultExpression: "focused", motionIntent: "POINT" },
  POINT_RIGHT: { defaultPose: "point_right", defaultExpression: "focused", motionIntent: "POINT" },
  WAVE: { defaultPose: "wave", defaultExpression: "encouraging", motionIntent: "WAVE" },
  CELEBRATE: { defaultPose: "celebrate", defaultExpression: "celebrating", motionIntent: "CELEBRATE" },
  DEMONSTRATE: { defaultPose: "brush_hair", defaultExpression: "focused", motionIntent: "DEMONSTRATE_ACTION" },
  ENCOURAGE: { defaultPose: "idle", defaultExpression: "encouraging", motionIntent: "SUPPORTIVE_GESTURE" },
  GUIDE_ATTENTION: { defaultPose: "point_right", defaultExpression: "focused", motionIntent: "GUIDE_ATTENTION" },
  MOVE_TO_TARGET: { defaultPose: null, defaultExpression: "focused", motionIntent: "MOVE_TO_TARGET" },
  BRUSH_HAIR: { defaultPose: "brush_hair", defaultExpression: "encouraging", motionIntent: "BRUSH_HAIR" },
  OBSERVE_ACTION: { defaultPose: "look_right", defaultExpression: "encouraging", motionIntent: "OBSERVE_ACTION" },
});

const ACTION_SUPPORT = Object.freeze({
  SUPPORTED_BY_EXISTING_ASSET: "SUPPORTED_BY_EXISTING_ASSET",
  SUPPORTED_BY_ANIMATION: "SUPPORTED_BY_ANIMATION",
  REQUIRES_MOTION_SYNTHESIS: "REQUIRES_MOTION_SYNTHESIS",
  UNSUPPORTED: "UNSUPPORTED",
});

function validateYimmaAction(action) {
  return { valid: typeof action === "string" && Boolean(ACTION_DEFINITIONS[action]), action, definition: ACTION_DEFINITIONS[action] || null };
}

function resolveYimmaActionSupport(action, assetResolver) {
  const validation = validateYimmaAction(action);
  if (!validation.valid) return { action, support: ACTION_SUPPORT.UNSUPPORTED, diagnostics: ["YIMMA_ACTION_UNKNOWN"] };
  const definition = validation.definition;
  if (!definition.defaultPose) return { action, support: ACTION_SUPPORT.REQUIRES_MOTION_SYNTHESIS, definition, diagnostics: ["YIMMA_ACTION_HAS_NO_EXISTING_POSE"] };
  const pose = assetResolver.resolvePose(definition.defaultPose);
  if (pose.resolved) return { action, support: ACTION_SUPPORT.SUPPORTED_BY_EXISTING_ASSET, definition, pose: pose.asset, diagnostics: [] };
  return { action, support: ACTION_SUPPORT.UNSUPPORTED, definition, diagnostics: [pose.code || "YIMMA_ACTION_POSE_UNAVAILABLE"] };
}

module.exports = { ACTION_DEFINITIONS, ACTION_SUPPORT, validateYimmaAction, resolveYimmaActionSupport };
