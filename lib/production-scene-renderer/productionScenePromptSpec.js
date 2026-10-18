"use strict";

function buildProductionScenePromptSpec(executionRequest) {
  return {
    contractName: "ProductionSceneGenerationSpec",
    schemaVersion: "1.0.0",
    executionRequestId: executionRequest.executionRequestId,
    scene: {
      description: executionRequest.sceneDescription,
      educationalIntent: executionRequest.educationalIntent,
      visualDirection: executionRequest.visualDirection,
    },
    actors: {
      yimmaIdentityLock: executionRequest.identityLock,
      learnerContinuity: executionRequest.learnerContinuity,
    },
    action: {
      semantic: executionRequest.teachingAction.actionSemantic,
      phase: executionRequest.teachingAction.phase,
      relationships: executionRequest.requiredRelationships,
      startState: executionRequest.teachingAction.startState,
      endState: executionRequest.teachingAction.endState,
      successRequirement: executionRequest.teachingAction.successRequirement || null,
    },
    continuity: executionRequest.continuity,
    regeneration: executionRequest.regeneration,
    referenceDescriptors: executionRequest.references,
    constraints: {
      requiredEntities: executionRequest.requiredEntities,
      forbiddenVisualOutcomes: executionRequest.forbiddenVisualOutcomes,
      outputRequirements: executionRequest.outputRequirements,
    },
  };
}

module.exports = { buildProductionScenePromptSpec };
