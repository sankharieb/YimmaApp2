"use strict";

const { PIPELINE_ARTIFACT_KEYS } = require("./types");
const { buildStageValidatorRegistry } = require("./contractsValidator");

function buildPipelineValidator(dependencies) {
  const registry = buildStageValidatorRegistry(dependencies);
  const { knowledgeGraphService } = dependencies;

  function validateArtifact(artifactKey, artifact) {
    const validator = registry[artifactKey];
    if (!validator) {
      throw new Error(`No validator registered for pipeline artifact: ${artifactKey}`);
    }
    return validator(artifact);
  }

  function validateArtifactCollection(artifacts) {
    const validated = {};
    for (const key of PIPELINE_ARTIFACT_KEYS) {
      if (artifacts[key] == null) {
        throw new Error(`Missing pipeline artifact: ${key}`);
      }
      validated[key] = validateArtifact(key, artifacts[key]);
    }

    const graphVersion = knowledgeGraphService.getGraphVersion();
    const graphArtifacts = [
      validated.developmentSnapshot,
      validated.growthPlan,
      validated.lessonBlueprint,
      validated.performanceBlueprint,
      validated.directionBlueprint,
    ];
    for (const artifact of graphArtifacts) {
      const artifactGraphVersion = artifact.graphVersion || graphVersion;
      if (artifactGraphVersion !== graphVersion) {
        throw new Error(
          `Pipeline graph mismatch: expected ${graphVersion}, received ${artifactGraphVersion}`
        );
      }
    }

    if (
      validated.growthPlan.childId !== validated.developmentSnapshot.childId ||
      validated.lessonBlueprint.childId !== validated.developmentSnapshot.childId ||
      validated.performanceBlueprint.childId !== validated.developmentSnapshot.childId ||
      validated.directionBlueprint.childId !== validated.developmentSnapshot.childId ||
      validated.characterPerformance.childId !== validated.developmentSnapshot.childId ||
      validated.renderPlan.childId !== validated.developmentSnapshot.childId
    ) {
      throw new Error("Pipeline childId mismatch across subsystem contracts");
    }

    if (
      validated.lessonBlueprint.lessonId !== validated.performanceBlueprint.lessonId ||
      validated.performanceBlueprint.performanceId !== validated.characterPerformance.performanceId ||
      validated.directionBlueprint.directionBlueprintId !== validated.characterPerformance.directionBlueprintId ||
      validated.renderPlan.characterPerformanceId !== validated.characterPerformance.characterPerformanceId ||
      validated.renderRequest.renderPlanId !== validated.renderPlan.renderPlanId ||
      validated.qualityReport.renderPlanId !== validated.renderPlan.renderPlanId ||
      validated.mediaAssetRecord.renderPlanId !== validated.renderPlan.renderPlanId
    ) {
      throw new Error("Pipeline contract linkage mismatch");
    }

    return validated;
  }

  return {
    validateArtifact,
    validateArtifactCollection,
  };
}

module.exports = {
  buildPipelineValidator,
};
