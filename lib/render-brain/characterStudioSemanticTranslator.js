"use strict";

const TRANSLATION_VERSION = "character_studio_semantics_v1";

const CONTEXTUAL_POSE_SEMANTICS = Object.freeze({
  demonstration_focus: Object.freeze({
    brush_hair: "brush_hair",
  }),
});

const DIRECT_POSE_SEMANTICS = Object.freeze({
  idle_open: "idle",
  celebration_bounded: "celebrate",
});

const DIRECTIONAL_POINT_SEMANTICS = Object.freeze({
  point_right: "point_right",
});

const EXPRESSION_SEMANTICS = Object.freeze({
  encouraging_smile: "encouraging",
  celebration_glow: "celebrating",
  thinking_focus: "focused",
  waiting_calm: "calm",
});

function resolvePoseSemantic({ targetSkillId, poseId, gestureIds = [] } = {}) {
  const contextual = CONTEXTUAL_POSE_SEMANTICS[poseId];
  if (contextual && contextual[targetSkillId]) {
    return contextual[targetSkillId];
  }

  if (DIRECT_POSE_SEMANTICS[poseId]) {
    return DIRECT_POSE_SEMANTICS[poseId];
  }

  if (poseId === "pointing_support") {
    const directionalGestures = gestureIds.filter((gestureId) =>
      Object.prototype.hasOwnProperty.call(DIRECTIONAL_POINT_SEMANTICS, gestureId)
    );
    return directionalGestures.length === 1
      ? DIRECTIONAL_POINT_SEMANTICS[directionalGestures[0]]
      : null;
  }

  return null;
}

function resolveExpressionSemantic({ expressionId } = {}) {
  return EXPRESSION_SEMANTICS[expressionId] || null;
}

function translateCharacterStudioSemantics({ targetSkillId, scenePerformance } = {}) {
  const sourcePoseId = scenePerformance?.poseId || null;
  const sourceExpressionId = scenePerformance?.expressionId || null;
  const poseSemantic = resolvePoseSemantic({
    targetSkillId,
    poseId: sourcePoseId,
    gestureIds: scenePerformance?.gestureIds || [],
  });
  const expressionSemantic = resolveExpressionSemantic({
    expressionId: sourceExpressionId,
  });

  return {
    translationVersion: TRANSLATION_VERSION,
    sourcePoseId,
    sourceExpressionId,
    poseSemantic,
    actionSemantic: poseSemantic,
    expressionSemantic,
  };
}

module.exports = {
  TRANSLATION_VERSION,
  CONTEXTUAL_POSE_SEMANTICS,
  DIRECT_POSE_SEMANTICS,
  DIRECTIONAL_POINT_SEMANTICS,
  EXPRESSION_SEMANTICS,
  resolvePoseSemantic,
  resolveExpressionSemantic,
  translateCharacterStudioSemantics,
};
