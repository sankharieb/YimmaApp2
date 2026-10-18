"use strict";

const { TEACHING_STRATEGIES, PARTICIPANT_TYPES } = require("./types");

function validateLessonStep(step) {
  const errors = [];
  if (step?.contractName !== "LessonStep" || step?.schemaVersion !== "1.0.0") errors.push("LESSON_STEP_CONTRACT_INVALID");
  for (const field of ["stepId", "skillId", "actionDefinitionId", "actionSemantic", "primaryObjectId", "promptLevel"]) if (typeof step?.[field] !== "string" || !step[field]) errors.push(`LESSON_STEP_FIELD_REQUIRED:${field}`);
  if (!step?.actor || typeof step.actor.participantId !== "string" || !PARTICIPANT_TYPES.includes(step.actor.participantType)) errors.push("LESSON_STEP_ACTOR_INVALID");
  if (!step?.startState || typeof step.startState !== "object" || Array.isArray(step.startState)) errors.push("LESSON_STEP_START_STATE_INVALID");
  if (!step?.targetState || typeof step.targetState !== "object" || Array.isArray(step.targetState)) errors.push("LESSON_STEP_TARGET_STATE_INVALID");
  if (!TEACHING_STRATEGIES.includes(step?.teachingStrategy)) errors.push("LESSON_STEP_TEACHING_STRATEGY_INVALID");
  if (!Array.isArray(step?.secondaryObjectIds) || !Array.isArray(step?.sensoryConsiderationIds)) errors.push("LESSON_STEP_ARRAY_FIELDS_INVALID");
  if (step?.goalLabel !== undefined && typeof step.goalLabel !== "string") errors.push("LESSON_STEP_GOAL_LABEL_INVALID");
  return { valid: errors.length === 0, errors };
}

function createLessonStep(input) {
  const step = { contractName: "LessonStep", schemaVersion: "1.0.0", secondaryObjectIds: [], sensoryConsiderationIds: [], goalLabel: "", metadata: {}, ...input };
  const validation = validateLessonStep(step);
  if (!validation.valid) {
    const error = new Error(validation.errors.join(", "));
    error.code = "MOTION_LESSON_STEP_INVALID";
    error.diagnostics = validation.errors;
    throw error;
  }
  return step;
}

module.exports = { validateLessonStep, createLessonStep };
