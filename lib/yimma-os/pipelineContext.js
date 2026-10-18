"use strict";

const fs = require("fs");
const path = require("path");
const { createKnowledgeGraphService } = require("../knowledge-graph/knowledgeGraphService");
const { createDevelopmentBrainService } = require("../development-brain/developmentBrainService");
const { createGrowthBrainService } = require("../growth-brain/growthBrainService");
const { createLessonBrainService } = require("../lesson-brain/lessonBrainService");
const { createPerformanceBlueprintService } = require("../performance-blueprint/performanceBlueprintService");
const { createExperienceBrainService } = require("../experience-brain/experienceBrainService");
const { createDirectorBrainService } = require("../director-brain/directorBrainService");
const { createCharacterBrainService } = require("../character-brain/characterBrainService");
const { createCharacterBibleLoader } = require("../character-brain/characterBibleLoader");
const { createRenderBrainService } = require("../render-brain/renderBrainService");
const {
  resolveLearnerVisualIdentityContract,
} = require("../learner-identity/learnerVisualIdentityContract");

function ensureDir(dirPath) {
  fs.mkdirSync(dirPath, { recursive: true });
}

function clone(value) {
  return JSON.parse(JSON.stringify(value));
}

function requireContextString(value, label) {
  if (typeof value !== "string" || value.trim().length === 0) {
    throw new Error(`${label} is required`);
  }
  return value.trim();
}

function createPipelineContext(options = {}) {
  const runRoot = path.resolve(options.runRoot);
  ensureDir(runRoot);
  const brainsRoot = path.join(runRoot, "brains");
  ensureDir(brainsRoot);

  const knowledgeGraphService = createKnowledgeGraphService();
  const characterBibleLoader = createCharacterBibleLoader();
  const developmentBrainService = createDevelopmentBrainService({
    dataRoot: path.join(brainsRoot, "development-brain"),
    knowledgeGraphService,
  });
  const growthBrainService = createGrowthBrainService({
    dataRoot: path.join(brainsRoot, "growth-brain"),
    knowledgeGraphService,
    developmentBrainService,
  });
  const lessonBrainService = createLessonBrainService({
    dataRoot: path.join(brainsRoot, "lesson-brain"),
    knowledgeGraphService,
    developmentBrainService,
    growthBrainService,
  });
  const performanceBlueprintService = createPerformanceBlueprintService({
    dataRoot: path.join(brainsRoot, "performance-blueprint"),
    knowledgeGraphService,
  });
  const experienceBrainService = createExperienceBrainService({
    dataRoot: path.join(brainsRoot, "experience-brain"),
    knowledgeGraphService,
  });
  const directorBrainService = createDirectorBrainService({
    dataRoot: path.join(brainsRoot, "director-brain"),
    knowledgeGraphService,
  });
  const characterBrainService = createCharacterBrainService({
    dataRoot: path.join(brainsRoot, "character-brain"),
    knowledgeGraphService,
    characterBibleLoader,
  });
  const renderBrainService = createRenderBrainService({
    dataRoot: path.join(brainsRoot, "render-brain"),
    knowledgeGraphService,
    characterBibleLoader,
  });

  const mission = options.mission && typeof options.mission === "object" ? options.mission : {};
  const childId = requireContextString(options.childId || mission.childId, "pipelineContext.childId");
  const requestedSkill = requireContextString(
    options.requestedSkill || mission.requestedSkill,
    "pipelineContext.requestedSkill"
  );
  const childProfile = options.childProfile ? clone(options.childProfile) : { childId };
  if (childProfile.childId == null) {
    childProfile.childId = childId;
  }
  if (childProfile.childId !== childId) {
    throw new Error(
      `pipelineContext.childProfile.childId must match pipelineContext.childId: ${childProfile.childId} !== ${childId}`
    );
  }
  const observations = options.observations == null ? [] : clone(options.observations);
  if (!Array.isArray(observations)) {
    throw new Error("pipelineContext.observations must be an array");
  }
  const skill = knowledgeGraphService.getSkill(requestedSkill);
  const targetDomain = options.targetDomain || skill.metadata?.developmentalDomain || null;
  const requestedBy = options.requestedBy || mission.requestedBy || null;
  const learnerVisualIdentity = resolveLearnerVisualIdentityContract({
    childId,
    learnerVisualIdentity: options.learnerVisualIdentity || mission.learnerVisualIdentity,
  });
  const caregiverContext = clone(options.caregiverContext || {});
  if (requestedBy && caregiverContext.requestedBy == null) {
    caregiverContext.requestedBy = requestedBy;
  }

  return {
    runRoot,
    brainsRoot,
    missionId: options.missionId || mission.missionId || null,
    requestedBy,
    missionMetadata: clone(options.missionMetadata || mission.metadata || {}),
    caregiverContext,
    learnerVisualIdentity,
    childProfile,
    observations,
    requestedSkill: skill.id,
    targetDomain,
    knowledgeGraphService,
    characterBibleLoader,
    developmentBrainService,
    growthBrainService,
    lessonBrainService,
    performanceBlueprintService,
    experienceBrainService,
    directorBrainService,
    characterBrainService,
    renderBrainService,
  };
}

module.exports = {
  createPipelineContext,
};
