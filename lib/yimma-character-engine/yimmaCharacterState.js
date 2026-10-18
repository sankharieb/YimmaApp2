"use strict";

const { validateYimmaAction } = require("./yimmaActionVocabulary");

const CHARACTER_ROLES = Object.freeze(["GUIDE", "DEMONSTRATOR", "OBSERVER", "ENCOURAGER", "ATTENTION_DIRECTOR"]);
const ORIENTATIONS = Object.freeze(["FRONT", "LEFT", "RIGHT", "THREE_QUARTER_LEFT", "THREE_QUARTER_RIGHT"]);

function validateYimmaCharacterState(state) {
  const errors = [];
  if (state?.contractName !== "YimmaCharacterState") errors.push("YIMMA_CHARACTER_STATE_CONTRACT_INVALID");
  if (state?.characterId !== "yimma") errors.push("YIMMA_CHARACTER_STATE_CHARACTER_INVALID");
  if (typeof state?.stateId !== "string" || !state.stateId) errors.push("YIMMA_CHARACTER_STATE_ID_REQUIRED");
  if (!CHARACTER_ROLES.includes(state?.role)) errors.push("YIMMA_CHARACTER_ROLE_INVALID");
  if (!validateYimmaAction(state?.action).valid) errors.push("YIMMA_CHARACTER_ACTION_INVALID");
  if (typeof state?.pose !== "string" || !state.pose) errors.push("YIMMA_CHARACTER_POSE_REQUIRED");
  if (typeof state?.expression !== "string" || !state.expression) errors.push("YIMMA_CHARACTER_EXPRESSION_REQUIRED");
  if (!ORIENTATIONS.includes(state?.orientation)) errors.push("YIMMA_CHARACTER_ORIENTATION_INVALID");
  if (typeof state?.attentionTarget !== "string" || !state.attentionTarget) errors.push("YIMMA_ATTENTION_TARGET_REQUIRED");
  if (typeof state?.continuityId !== "string" || !state.continuityId) errors.push("YIMMA_CONTINUITY_ID_REQUIRED");
  if (!state?.screenPosition || !["LEFT", "CENTER", "RIGHT"].includes(state.screenPosition.anchor)) errors.push("YIMMA_SCREEN_POSITION_INVALID");
  if (typeof state?.scale !== "number" || state.scale <= 0 || state.scale > 2) errors.push("YIMMA_SCALE_INVALID");
  if (state?.entityCompositionConstraint !== undefined && state.entityCompositionConstraint !== null) {
    if (!Array.isArray(state.entityCompositionConstraint.disallowedEmbeddedEntitySemantics)) errors.push("YIMMA_ENTITY_COMPOSITION_CONSTRAINT_INVALID");
  }
  return { valid: errors.length === 0, errors };
}

function createYimmaCharacterState(input) {
  const state = { contractName: "YimmaCharacterState", schemaVersion: "1.0.0", characterId: "yimma", actionPhase: null, interactionTarget: null, approvedPreviousFrameEvidence: null, ...input };
  const validation = validateYimmaCharacterState(state);
  if (!validation.valid) {
    const error = new Error(validation.errors.join(", "));
    error.code = "YIMMA_CHARACTER_STATE_INVALID";
    error.diagnostics = validation.errors;
    throw error;
  }
  return state;
}

module.exports = { CHARACTER_ROLES, ORIENTATIONS, validateYimmaCharacterState, createYimmaCharacterState };
