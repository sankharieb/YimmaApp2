"use strict";

function clone(value) {
  return JSON.parse(JSON.stringify(value));
}

function bindProductionYimmaCharacterLayer(layer, sceneContext = {}) {
  if (layer?.contractName !== "ProductionYimmaCharacterLayer") {
    const error = new Error("ProductionYimmaCharacterLayer is required.");
    error.code = "PRODUCTION_YIMMA_CHARACTER_LAYER_REQUIRED";
    throw error;
  }
  const state = layer.resolvedState;
  if (state?.productionReadiness !== "READY") {
    const error = new Error("Yimma character state must be production ready.");
    error.code = "PRODUCTION_YIMMA_CHARACTER_STATE_NOT_READY";
    throw error;
  }
  return {
    ...clone(layer),
    sceneId: sceneContext.sceneId,
    sceneIndex: sceneContext.sceneIndex,
    characterDefinitionVersion: state.characterDefinitionVersion,
    canonicalFingerprint: state.canonicalFingerprint,
    role: state.role,
    pose: clone(state.selectedPose),
    expression: clone(state.selectedExpression),
    orientation: state.orientation,
    normalizedPosition: clone(state.screenPosition),
    identityEvidence: clone(state.canonicalIdentityEvidence),
    continuityId: state.continuityId,
    incomingTransition: clone(sceneContext.incomingTransition || layer.motionTransitionMetadata || null),
    outgoingTransition: clone(sceneContext.outgoingTransition || null),
    motionSynthesisRequired: Boolean(sceneContext.motionSynthesisRequired),
    productionReadiness: state.productionReadiness,
    diagnostics: clone(state.diagnostics || []),
  };
}

function resolveProductionYimmaCharacterLayer(characterEngine, characterState, sceneContext = {}) {
  if (!characterEngine || typeof characterEngine.resolveSceneCharacterLayer !== "function") {
    throw new Error("YIMMA_CHARACTER_ENGINE_REQUIRED");
  }
  const resolution = characterEngine.resolveSceneCharacterLayer(characterState, sceneContext.previousResolvedState || null);
  if (!resolution.resolved || !resolution.layer) return resolution;
  return {
    ...resolution,
    layer: bindProductionYimmaCharacterLayer(resolution.layer, {
      ...sceneContext,
      incomingTransition: resolution.transition,
      motionSynthesisRequired: resolution.transition?.motionSynthesisRequired === true,
    }),
  };
}

module.exports = { bindProductionYimmaCharacterLayer, resolveProductionYimmaCharacterLayer };
