"use strict";

const { buildYimmaCharacterDefinition } = require("./yimmaCharacterDefinition");
const { createYimmaCharacterAssetResolver } = require("./yimmaCharacterAssetResolver");
const { resolveYimmaCharacterState } = require("./resolvedYimmaCharacterState");
const { resolveYimmaActionSupport } = require("./yimmaActionVocabulary");
const { buildYimmaCharacterContinuityState, validateYimmaCharacterContinuity } = require("./yimmaCharacterContinuity");
const { deriveYimmaCharacterTransition } = require("./yimmaCharacterTransition");
const { buildProductionYimmaCharacterLayer } = require("./productionYimmaCharacterLayer");

function createYimmaCharacterEngine(options = {}) {
  const assetResolver = options.assetResolver || createYimmaCharacterAssetResolver(options);
  let definition = options.definition || null;

  function loadCharacterDefinition() {
    if (!definition) definition = buildYimmaCharacterDefinition({ ...options, registryService: assetResolver.registryService });
    return JSON.parse(JSON.stringify(definition));
  }

  function resolveState(state) {
    return resolveYimmaCharacterState(state, { definition: loadCharacterDefinition(), assetResolver });
  }

  function resolveAction(action) {
    return resolveYimmaActionSupport(action, assetResolver);
  }

  function deriveTransition(startState, endState) {
    return deriveYimmaCharacterTransition(startState, endState);
  }

  function validateContinuity(previousState, currentState) {
    return validateYimmaCharacterContinuity(previousState, currentState);
  }

  function resolveSceneCharacterLayer(state, previousResolvedState = null) {
    const resolution = resolveState(state);
    if (!resolution.resolved) return { ...resolution, layer: null };
    const transition = previousResolvedState ? deriveTransition(previousResolvedState, resolution.state) : null;
    const continuity = buildYimmaCharacterContinuityState(previousResolvedState, resolution.state);
    return { ...resolution, layer: buildProductionYimmaCharacterLayer(resolution.state, continuity, transition), transition, continuity };
  }

  function explainResolution(resolution) {
    return {
      resolved: resolution.resolved,
      code: resolution.code,
      characterId: resolution.state?.characterId || "yimma",
      stateId: resolution.state?.stateId || null,
      canonicalFingerprint: resolution.state?.canonicalFingerprint || null,
      poseAssetId: resolution.state?.selectedPose?.assetId || null,
      expressionAssetId: resolution.state?.selectedExpression?.assetId || null,
      productionReadiness: resolution.state?.productionReadiness || "BLOCKED",
      motionRequirement: resolution.state?.motionRequirement || null,
      diagnostics: resolution.diagnostics || [],
      warnings: resolution.state?.warnings || [],
    };
  }

  return { loadCharacterDefinition, resolveState, resolveAction, resolveSceneCharacterLayer, deriveTransition, validateContinuity, explainResolution, assetResolver };
}

module.exports = { createYimmaCharacterEngine };
