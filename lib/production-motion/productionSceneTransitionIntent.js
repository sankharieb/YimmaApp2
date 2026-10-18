"use strict";

const TRANSITION_INTENTS = Object.freeze(["CUT", "SOFT_CUT", "MATCH_ACTION", "CONTINUOUS_ACTION", "HOLD_AND_CUT"]);

function createProductionSceneTransitionIntent(input) {
  const transition = {
    contractName: "ProductionSceneTransitionIntent",
    schemaVersion: "1.0.0",
    transitionId: input.transitionId,
    fromSceneId: input.fromSceneId,
    toSceneId: input.toSceneId || null,
    intent: input.intent,
    durationMs: input.durationMs,
    continuityRequirements: [...(input.continuityRequirements || [])],
    actionBridge: input.actionBridge || null,
    terminal: input.terminal === true,
  };
  const validation = validateProductionSceneTransitionIntent(transition);
  if (!validation.valid) {
    const error = new Error(validation.errors.join(", "));
    error.code = "PRODUCTION_SCENE_TRANSITION_INTENT_INVALID";
    throw error;
  }
  return transition;
}

function validateProductionSceneTransitionIntent(value) {
  const errors = [];
  if (value?.contractName !== "ProductionSceneTransitionIntent") errors.push("TRANSITION_CONTRACT_INVALID");
  if (!TRANSITION_INTENTS.includes(value?.intent)) errors.push("TRANSITION_INTENT_INVALID");
  if (typeof value?.fromSceneId !== "string" || !value.fromSceneId) errors.push("TRANSITION_FROM_SCENE_REQUIRED");
  if (!value?.terminal && (typeof value?.toSceneId !== "string" || !value.toSceneId)) errors.push("TRANSITION_TO_SCENE_REQUIRED");
  if (!Number.isInteger(value?.durationMs) || value.durationMs < 0) errors.push("TRANSITION_DURATION_INVALID");
  if (!Array.isArray(value?.continuityRequirements)) errors.push("TRANSITION_CONTINUITY_REQUIRED");
  return { valid: errors.length === 0, errors };
}

module.exports = { TRANSITION_INTENTS, createProductionSceneTransitionIntent, validateProductionSceneTransitionIntent };
