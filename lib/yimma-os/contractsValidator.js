"use strict";

const { validateDevelopmentSnapshot, validateGrowthPlan } = require("../growth-brain/validation");
const { validateLessonBlueprint } = require("../lesson-brain/validation");
const { validatePerformanceBlueprint } = require("../performance-blueprint/validation");
const { validateSessionState } = require("../experience-brain/validation");
const { validateDirectionBlueprint } = require("../director-brain/validation");
const { validateCharacterPerformance } = require("../character-brain/validation");
const {
  validateRenderPlan,
  validateRenderRequest,
  validateQualityReport,
  validateMediaAssetRecord,
} = require("../render-brain/validation");
const { assertValidLearningEpisodeTimeline } = require("../learning-episode-timeline");

function buildStageValidatorRegistry(dependencies) {
  const { knowledgeGraphService, characterBibleLoader } = dependencies;
  return {
    developmentSnapshot(artifact) {
      return validateDevelopmentSnapshot(artifact, knowledgeGraphService);
    },
    growthPlan(artifact) {
      return validateGrowthPlan(artifact, knowledgeGraphService);
    },
    lessonBlueprint(artifact) {
      return validateLessonBlueprint(artifact, knowledgeGraphService);
    },
    performanceBlueprint(artifact) {
      return validatePerformanceBlueprint(artifact, knowledgeGraphService);
    },
    experienceSession(artifact) {
      validateSessionState(artifact.sessionState);
      return JSON.parse(JSON.stringify(artifact));
    },
    directionBlueprint(artifact) {
      return validateDirectionBlueprint(artifact, knowledgeGraphService);
    },
    characterPerformance(artifact) {
      return validateCharacterPerformance(artifact, knowledgeGraphService, characterBibleLoader);
    },
    renderPlan(artifact) {
      return validateRenderPlan(artifact);
    },
    renderRequest(artifact) {
      return validateRenderRequest(artifact);
    },
    learningEpisodeTimeline(artifact) {
      return assertValidLearningEpisodeTimeline(artifact);
    },
    qualityReport(artifact) {
      return validateQualityReport(artifact);
    },
    mediaAssetRecord(artifact) {
      return validateMediaAssetRecord(artifact);
    },
  };
}

module.exports = {
  buildStageValidatorRegistry,
};
