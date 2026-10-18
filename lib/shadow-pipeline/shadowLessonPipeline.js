"use strict";

const path = require("path");
const { createActionOntologyRepository } = require("../motion-brain/actionOntologyRepository");
const { createMotionBrainService } = require("../motion-brain/motionBrainService");
const { createYimmaCharacterEngine, createYimmaCharacterState } = require("../yimma-character-engine");
const { resolveProductionYimmaCharacterLayer } = require("../production-scene-renderer/productionYimmaCharacterIntegration");
const { motionPlanToProductionBlueprint } = require("../production-motion/motionPlanToProductionBlueprint");
const { validateProductionSceneMotionBlueprint } = require("../production-motion/productionSceneMotionBlueprint");
const { createShadowLessonDefinitionRepository } = require("./lessonDefinitionRepository");
const { createLessonStepEmitterAdapter } = require("./lessonStepEmitterAdapter");
const { buildShadowVisualDirection } = require("./visualDirectorAdapter");
const { validateLessonContinuity } = require("./continuityValidator");

function clone(value) { return JSON.parse(JSON.stringify(value)); }

function createShadowLessonPipeline(options = {}) {
  const projectRoot = path.resolve(options.projectRoot || process.cwd());
  const lessonRepository = options.lessonRepository || createShadowLessonDefinitionRepository({ projectRoot });
  const lessonStepEmitter = options.lessonStepEmitter || createLessonStepEmitterAdapter(lessonRepository);
  const ontologyRepository = options.ontologyRepository || createActionOntologyRepository({ projectRoot, ontologyDirectory: options.ontologyDirectory || "data/shadow-pipeline-fixtures/action-ontology" });
  const motionBrain = options.motionBrain || createMotionBrainService({ repository: ontologyRepository });
  const characterEngine = options.characterEngine || createYimmaCharacterEngine({ projectRoot });

  function runLesson(lessonKey) {
    const emitted = lessonStepEmitter.emitLesson(lessonKey);
    const lesson = emitted.lesson;
    const scenes = [];
    let previousResolvedState = null;
    let incomingTransition = null;

    for (const scene of lesson.scenes) {
      const interpreted = motionBrain.interpretLessonStep(scene.lessonStep);
      if (!interpreted.ok) {
        const error = new Error(interpreted.code);
        error.code = interpreted.code;
        error.diagnostics = interpreted.diagnostics;
        throw error;
      }
      const characterResolution = resolveProductionYimmaCharacterLayer(characterEngine, createYimmaCharacterState(scene.characterState), {
        sceneId: scene.sceneId,
        sceneIndex: scene.sceneIndex,
        previousResolvedState,
      });
      if (!characterResolution.resolved) {
        const error = new Error(characterResolution.code || "SHADOW_CHARACTER_RESOLUTION_BLOCKED");
        error.code = characterResolution.code || "SHADOW_CHARACTER_RESOLUTION_BLOCKED";
        throw error;
      }
      const planned = motionBrain.planTeachingAction(interpreted.teachingAction, { yimmaCharacterLayer: characterResolution.layer });
      if (!planned.ok) {
        const error = new Error(planned.code);
        error.code = planned.code;
        throw error;
      }
      const visualDirection = buildShadowVisualDirection(scene, planned.motionPlan);
      const continuity = {
        learner: clone(lesson.continuityProfile.learner),
        environment: clone(lesson.continuityProfile.environment),
        primaryObject: clone(lesson.continuityProfile.primaryObject),
      };
      const nextScene = lesson.scenes[scene.sceneIndex] || null;
      const productionBlueprint = motionPlanToProductionBlueprint(planned.motionPlan, {
        lessonProductionId: lesson.lessonId,
        sceneId: scene.sceneId,
        sceneIndex: scene.sceneIndex,
        nextSceneId: nextScene?.sceneId || null,
        educationalGoal: scene.educationalIntent,
        visualDirection: visualDirection.productionBridge,
        continuity: { input: scenes.at(-1)?.continuity || null, output: continuity, lockedIds: { learner: continuity.learner.continuityId, environment: continuity.environment.continuityId, primaryObject: continuity.primaryObject.continuityId } },
        continuityRequirements: ["PRESERVE_YIMMA_IDENTITY", "PRESERVE_LEARNER_IDENTITY", "PRESERVE_PRIMARY_OBJECT", "PRESERVE_ENVIRONMENT"],
        continuityValidated: true,
        incomingTransition,
      });
      const blueprintValidation = validateProductionSceneMotionBlueprint(productionBlueprint);
      if (!blueprintValidation.valid) {
        const error = new Error(blueprintValidation.errors.join(", "));
        error.code = "SHADOW_PRODUCTION_BLUEPRINT_INVALID";
        throw error;
      }
      scenes.push({
        sceneId: scene.sceneId,
        sceneIndex: scene.sceneIndex,
        progressionStage: scene.progressionStage,
        status: "READY",
        lessonStep: scene.lessonStep,
        teachingAction: interpreted.teachingAction,
        motionPlan: planned.motionPlan,
        characterLayer: characterResolution.layer,
        visualDirection,
        productionBlueprint,
        continuity,
      });
      previousResolvedState = characterResolution.state;
      incomingTransition = productionBlueprint.transitions.outgoing;
    }

    const continuity = validateLessonContinuity(lesson, scenes);
    const artifactLineage = scenes.flatMap((scene) => ["lesson_step", "teaching_action", "motion_plan", "character_layer", "visual_direction", "production_blueprint"].map((kind) => ({ sceneId: scene.sceneId, kind, producedBy: kind === "motion_plan" ? "motion_brain" : kind === "character_layer" ? "yimma_character_engine" : kind === "visual_direction" ? "director_brain" : kind === "production_blueprint" ? "production_motion" : "shadow_lesson_pipeline" })));
    return {
      contractName: "ShadowLessonPipelineResult",
      schemaVersion: "1.0.0",
      lessonId: lesson.lessonId,
      skillId: lesson.skillId,
      pipelineVersion: lesson.pipelineVersion,
      lessonBrainEvidence: emitted.evidence,
      scenes,
      lessonContinuitySummary: { status: continuity.status, errors: continuity.errors },
      characterContinuitySummary: continuity.yimma,
      learnerContinuitySummary: continuity.learner,
      objectContinuitySummary: continuity.object,
      environmentContinuitySummary: continuity.environment,
      teachingProgressionSummary: { valid: continuity.errors.every((error) => !error.startsWith("TEACHING_PROGRESSION")), stages: continuity.progression, contactContinuity: continuity.contactContinuity },
      validation: { status: continuity.valid ? "READY" : "BLOCKED", errors: continuity.errors, completedScenes: scenes.length, failedScenes: continuity.valid ? 0 : 1 },
      artifactLineage,
      executionCounts: { networkCalls: 0, providerCalls: 0, imageGenerations: 0, videoGenerations: 0, audioGenerations: 0 },
    };
  }

  return { runLesson, lessonRepository, lessonStepEmitter, ontologyRepository, motionBrain, characterEngine };
}

module.exports = { createShadowLessonPipeline };
