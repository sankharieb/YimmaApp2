"use strict";

const fs = require("fs");
const path = require("path");
const { createLessonStep } = require("../motion-brain/lessonStepValidation");

function clone(value) { return JSON.parse(JSON.stringify(value)); }

function validateShadowLessonDefinition(definition) {
  const errors = [];
  if (definition?.contractName !== "ShadowLessonDefinition" || definition?.schemaVersion !== "1.0.0") errors.push("SHADOW_LESSON_CONTRACT_INVALID");
  for (const field of ["lessonId", "skillId", "pipelineVersion"]) if (typeof definition?.[field] !== "string" || !definition[field]) errors.push(`SHADOW_LESSON_FIELD_REQUIRED:${field}`);
  if (!Array.isArray(definition?.scenes) || definition.scenes.length < 2) errors.push("SHADOW_LESSON_SCENES_REQUIRED");
  for (const [index, scene] of (definition?.scenes || []).entries()) {
    if (scene.sceneIndex !== index + 1) errors.push(`SHADOW_LESSON_SCENE_ORDER_INVALID:${index + 1}`);
    if (typeof scene.sceneId !== "string" || !scene.sceneId || typeof scene.progressionStage !== "string" || !scene.progressionStage) errors.push(`SHADOW_LESSON_SCENE_FIELDS_INVALID:${index + 1}`);
  }
  for (const field of ["learner", "environment", "primaryObject"]) if (!definition?.continuityProfile?.[field]) errors.push(`SHADOW_LESSON_CONTINUITY_REQUIRED:${field}`);
  return { valid: errors.length === 0, errors };
}

function createShadowLessonDefinitionRepository(options = {}) {
  const projectRoot = path.resolve(options.projectRoot || process.cwd());
  const lessonDirectory = path.resolve(projectRoot, options.lessonDirectory || "data/shadow-lessons");

  function loadLesson(lessonKey) {
    const filePath = path.join(lessonDirectory, `${lessonKey}.v1.json`);
    if (!fs.existsSync(filePath)) {
      const error = new Error(`Shadow lesson not found: ${lessonKey}`);
      error.code = "SHADOW_LESSON_NOT_FOUND";
      throw error;
    }
    const definition = JSON.parse(fs.readFileSync(filePath, "utf8"));
    const validation = validateShadowLessonDefinition(definition);
    if (!validation.valid) {
      const error = new Error(validation.errors.join(", "));
      error.code = "SHADOW_LESSON_INVALID";
      error.diagnostics = validation.errors;
      throw error;
    }
    definition.scenes = definition.scenes.map((scene) => ({
      ...scene,
      lessonStep: createLessonStep({ ...scene.lessonStep, skillId: definition.skillId }),
    }));
    return clone(definition);
  }

  return { lessonDirectory, loadLesson };
}

module.exports = { validateShadowLessonDefinition, createShadowLessonDefinitionRepository };
