"use strict";

function createVisualSceneSpecification(input) {
  return Object.freeze({
    specificationVersion: "1.0.0",
    sceneId: input.sceneId,
    lessonId: input.lessonId,
    skillId: input.skillId,
    entities: input.entities,
    relationships: input.relationships,
    teachingConstraints: input.teachingConstraints,
    identityConstraints: input.identityConstraints,
    continuityConstraints: input.continuityConstraints,
    compositionIntent: input.compositionIntent,
    sensoryConstraints: input.sensoryConstraints,
    synthesisRequirements: input.synthesisRequirements,
    complexityClassification: input.complexityClassification,
    renderStrategyDecision: input.renderStrategyDecision,
    provenance: input.provenance,
  });
}

module.exports = {
  createVisualSceneSpecification,
};
