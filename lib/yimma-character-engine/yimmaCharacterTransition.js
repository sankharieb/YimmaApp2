"use strict";

const { validateYimmaCharacterContinuity } = require("./yimmaCharacterContinuity");

function deriveMotionIntent(startState, endState) {
  if (startState.semanticAction === "BRUSH_HAIR" && endState.semanticAction === "BRUSH_HAIR" && startState.actionPhase !== endState.actionPhase) return "BRUSH_HAIR_DOWNWARD_STROKE";
  if (startState.selectedPose?.assetId !== endState.selectedPose?.assetId) return endState.actionMotionIntent;
  if (startState.attentionTarget !== endState.attentionTarget) return "ATTENTION_SHIFT";
  return "SUPPORTIVE_HOLD";
}

function deriveYimmaCharacterTransition(startState, endState) {
  const continuity = validateYimmaCharacterContinuity(startState, endState);
  const poseChanged = startState.selectedPose?.assetId !== endState.selectedPose?.assetId;
  const expressionChanged = startState.selectedExpression?.assetId !== endState.selectedExpression?.assetId;
  const actionPhaseChanged = startState.actionPhase !== endState.actionPhase;
  const animationEvidence = endState.selectedAnimationEvidence || null;
  const transitionType = !poseChanged && !expressionChanged && !actionPhaseChanged ? "STATIC_HOLD" : animationEvidence ? "APPROVED_ANIMATION" : "MOTION_SYNTHESIS_REQUIRED";
  return {
    contractName: "YimmaCharacterTransition",
    schemaVersion: "1.0.0",
    transitionId: `${startState.stateId}_to_${endState.stateId}`,
    characterId: "yimma",
    startStateId: startState.stateId,
    endStateId: endState.stateId,
    motionIntent: deriveMotionIntent(startState, endState),
    bodyMotion: { poseChanged, from: startState.selectedPose?.semanticName || null, to: endState.selectedPose?.semanticName || null, actionPhaseChanged },
    attentionMotion: { from: startState.attentionTarget, to: endState.attentionTarget },
    orientationChange: { from: startState.orientation, to: endState.orientation },
    screenPositionChange: { from: startState.screenPosition, to: endState.screenPosition },
    recommendedDurationMs: transitionType === "STATIC_HOLD" ? 500 : 900,
    holdBeforeMs: 300,
    holdAfterMs: 600,
    transitionType,
    motionSynthesisRequired: transitionType === "MOTION_SYNTHESIS_REQUIRED",
    animationEvidence,
    continuityConstraints: { canonicalFingerprint: endState.canonicalFingerprint, characterDefinitionVersion: endState.characterDefinitionVersion, continuityId: endState.continuityId },
    continuityValid: continuity.valid,
    diagnostics: continuity.errors,
  };
}

module.exports = { deriveMotionIntent, deriveYimmaCharacterTransition };
