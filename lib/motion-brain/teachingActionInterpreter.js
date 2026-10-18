"use strict";

const { validateLessonStep } = require("./lessonStepValidation");
const { createActionOntologyRepository } = require("./actionOntologyRepository");

function clone(value) { return JSON.parse(JSON.stringify(value)); }

function bindPrimaryObject(value, primaryObjectId) {
  if (Array.isArray(value)) return value.map((entry) => bindPrimaryObject(entry, primaryObjectId));
  if (value && typeof value === "object") return Object.fromEntries(Object.entries(value).map(([key, entry]) => [key, bindPrimaryObject(entry, primaryObjectId)]));
  return value === "$PRIMARY_OBJECT" ? primaryObjectId : value;
}

function createTeachingActionInterpreter(options = {}) {
  const repository = options.repository || createActionOntologyRepository(options);

  function interpret(lessonStep) {
    const stepValidation = validateLessonStep(lessonStep);
    if (!stepValidation.valid) return { ok: false, status: "BLOCKED", code: "MOTION_LESSON_STEP_INVALID", diagnostics: stepValidation.errors };
    let definition;
    try { definition = repository.getActionDefinition(lessonStep.actionDefinitionId); }
    catch (error) { return { ok: false, status: "BLOCKED", code: error.code || "MOTION_ACTION_DEFINITION_MALFORMED", diagnostics: error.diagnostics || [error.message] }; }
    if (!definition) return { ok: false, status: "BLOCKED", code: "MOTION_ACTION_DEFINITION_NOT_FOUND", diagnostics: [] };
    const skillCompatible = definition.applicableSkillIds.includes(lessonStep.skillId) || definition.applicableSkillIds.includes("*");
    if (!skillCompatible) return { ok: false, status: "BLOCKED", code: "MOTION_ACTION_SKILL_INCOMPATIBLE", diagnostics: [] };
    if (definition.actionSemantic !== lessonStep.actionSemantic) return { ok: false, status: "BLOCKED", code: "MOTION_ACTION_SEMANTIC_MISMATCH", diagnostics: [] };
    if (definition.actorRequirements.participantId !== lessonStep.actor.participantId || definition.actorRequirements.participantType !== lessonStep.actor.participantType) return { ok: false, status: "BLOCKED", code: "MOTION_ACTION_ACTOR_INCOMPATIBLE", diagnostics: [] };
    if (definition.primaryObjectRequirement.objectId !== "$PRIMARY_OBJECT" && definition.primaryObjectRequirement.objectId !== lessonStep.primaryObjectId) return { ok: false, status: "BLOCKED", code: "MOTION_REQUIRED_OBJECT_UNAVAILABLE", diagnostics: [] };
    const boundDefinition = bindPrimaryObject(definition, lessonStep.primaryObjectId);
    return {
      ok: true,
      status: "READY",
      teachingAction: {
        contractName: "TeachingAction",
        schemaVersion: "1.0.0",
        actionId: `teaching_action_${lessonStep.stepId}`,
        lessonStepId: lessonStep.stepId,
        actionDefinitionId: definition.actionDefinitionId,
        actionSemantic: definition.actionSemantic,
        skillId: lessonStep.skillId,
        actor: clone(lessonStep.actor),
        primaryObjectId: lessonStep.primaryObjectId,
        secondaryObjectIds: [...lessonStep.secondaryObjectIds],
        motorComponents: clone(boundDefinition.motorComponents),
        objectRelationships: clone(boundDefinition.objectRelationships),
        contactRelationships: clone(boundDefinition.contactRequirements),
        startState: clone(lessonStep.startState),
        targetState: clone(lessonStep.targetState),
        startStateRequirements: clone(boundDefinition.startStateRequirements),
        endStateRequirements: clone(boundDefinition.endStateRequirements),
        observableSuccess: clone(boundDefinition.observableSuccess),
        commonErrors: clone(boundDefinition.commonErrors),
        sensoryConsiderations: [...new Set([...lessonStep.sensoryConsiderationIds, ...definition.sensoryTags])].sort(),
        teachingStrategy: lessonStep.teachingStrategy,
        promptLevel: lessonStep.promptLevel,
        defaultMotionIntent: definition.defaultMotionIntent,
        actionDefinitionVersion: definition.schemaVersion,
        ontologyVersion: definition.ontologyVersion,
      },
    };
  }

  return { interpret, repository };
}

module.exports = { bindPrimaryObject, createTeachingActionInterpreter };
