"use strict";

function buildProductionYimmaCharacterLayer(resolvedState, continuityState, transition = null) {
  return {
    contractName: "ProductionYimmaCharacterLayer",
    schemaVersion: "1.0.0",
    characterId: "yimma",
    resolvedState,
    canonicalIdentityEvidence: resolvedState.canonicalIdentityEvidence,
    visualBounds: { coordinateSpace: "NORMALIZED_SCENE", anchor: resolvedState.screenPosition.anchor, scale: resolvedState.scale },
    screenPosition: resolvedState.screenPosition,
    scale: resolvedState.scale,
    depthLayerIntent: resolvedState.role === "DEMONSTRATOR" ? "TEACHING_SUPPORT_FOREGROUND" : "GUIDE_SECONDARY",
    interactionTarget: resolvedState.interactionTarget,
    attentionTarget: resolvedState.attentionTarget,
    action: resolvedState.semanticAction,
    contactRelationships: [],
    continuityState,
    motionTransitionMetadata: transition,
    educationalHierarchy: ["TEACHING_ACTION", "LEARNER", "REQUIRED_TEACHING_OBJECT", "YIMMA", "ENVIRONMENT"],
  };
}

module.exports = { buildProductionYimmaCharacterLayer };
