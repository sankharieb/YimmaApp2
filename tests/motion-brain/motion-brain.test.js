"use strict";

const assert = require("assert");
const fs = require("fs");
const path = require("path");
const { validateLessonStep, createLessonStep } = require("../../lib/motion-brain/lessonStepValidation");
const { validateActionDefinition } = require("../../lib/motion-brain/actionOntologyValidation");
const { createActionOntologyRepository } = require("../../lib/motion-brain/actionOntologyRepository");
const { createTeachingActionInterpreter } = require("../../lib/motion-brain/teachingActionInterpreter");
const { createMotionBrainService } = require("../../lib/motion-brain/motionBrainService");
const { validateMotionPlan } = require("../../lib/motion-brain/motionPlanValidator");
const { motionPlanToProductionBlueprint } = require("../../lib/production-motion/motionPlanToProductionBlueprint");
const { validateProductionSceneMotionBlueprint } = require("../../lib/production-motion/productionSceneMotionBlueprint");
const { buildBrushHairYimmaCharacterPlan } = require("../../lib/yimma-character-engine/brushHairCharacterPlan");
const { buildFixtureInputs, buildFixtureArtifacts } = require("../../scripts/build-motion-brain-fixtures");

function clone(value) { return JSON.parse(JSON.stringify(value)); }

function runMotionBrainTests() {
  const projectRoot = path.resolve(__dirname, "../..");
  const inputs = buildFixtureInputs();
  const firstStep = inputs[0].step;
  const secondStep = inputs[1].step;
  assert.strictEqual(validateLessonStep(firstStep).valid, true);
  assert.strictEqual(validateLessonStep(secondStep).valid, true);
  assert.strictEqual(validateLessonStep({ contractName: "LessonStep", schemaVersion: "1.0.0", goalLabel: "please infer motion from this sentence" }).valid, false);

  const repository = createActionOntologyRepository({ projectRoot, ontologyDirectory: "data/shadow-pipeline-fixtures/action-ontology" });
  const definitions = repository.loadDefinitions();
  assert.strictEqual(definitions.length, 7);
  definitions.forEach((definition) => assert.strictEqual(validateActionDefinition(definition).valid, true));
  const malformed = clone(definitions[0]);
  malformed.motorComponents[0].primitive = "UNKNOWN_PRIMITIVE";
  assert(validateActionDefinition(malformed).errors.some((error) => error.startsWith("ACTION_DEFINITION_PRIMITIVE_INVALID")));
  const malformedInterpreter = createTeachingActionInterpreter({ repository: { getActionDefinition() { const error = new Error("invalid"); error.code = "MOTION_ACTION_DEFINITION_MALFORMED"; throw error; } } });
  assert.strictEqual(malformedInterpreter.interpret(firstStep).code, "MOTION_ACTION_DEFINITION_MALFORMED");

  const service = createMotionBrainService({ projectRoot, ontologyDirectory: "data/shadow-pipeline-fixtures/action-ontology" });
  const firstResult = service.planLessonStep(firstStep);
  const secondResult = service.planLessonStep(secondStep);
  assert.strictEqual(firstResult.ok, true);
  assert.strictEqual(secondResult.ok, true);
  assert.strictEqual(firstResult.teachingAction.contractName, "TeachingAction");
  assert.strictEqual(secondResult.teachingAction.contractName, "TeachingAction");
  assert.strictEqual(firstResult.motionPlan.contractName, "MotionPlan");
  assert.strictEqual(secondResult.motionPlan.contractName, "MotionPlan");
  assert.strictEqual(validateMotionPlan(firstResult.motionPlan).valid, true);
  assert.strictEqual(validateMotionPlan(secondResult.motionPlan).valid, true);

  const relabeled = clone(firstStep);
  relabeled.goalLabel = "completely unrelated display-only wording";
  relabeled.metadata = { changed: true };
  const relabeledResult = service.planLessonStep(relabeled);
  assert.deepStrictEqual(relabeledResult.teachingAction, firstResult.teachingAction);
  assert.deepStrictEqual(relabeledResult.motionPlan, firstResult.motionPlan);

  const unknown = clone(firstStep);
  unknown.actionDefinitionId = "missing_definition";
  assert.strictEqual(service.planLessonStep(unknown).code, "MOTION_ACTION_DEFINITION_NOT_FOUND");
  const wrongActor = clone(firstStep);
  wrongActor.actor = { participantId: "caregiver", participantType: "CAREGIVER" };
  assert.strictEqual(service.planLessonStep(wrongActor).code, "MOTION_ACTION_ACTOR_INCOMPATIBLE");
  const missingObject = clone(firstStep);
  missingObject.primaryObjectId = "unavailable_object";
  assert.strictEqual(service.planLessonStep(missingObject).code, "MOTION_REQUIRED_OBJECT_UNAVAILABLE");

  const firstContacts = firstResult.motionPlan.contactEvents;
  assert(firstContacts.some((event) => event.eventType === "START" && event.spatialIntent === "top_of_hair"));
  assert(firstContacts.some((event) => event.eventType === "MAINTAIN" && event.spatialIntent === "top_of_hair_TO_lower_hair"));
  const firstGroup = firstResult.motionPlan.coordinatedMotionGroups[0];
  assert(firstGroup.participants.includes("learner:right_hand"));
  assert(firstGroup.participants.includes("object:hairbrush"));
  assert(firstGroup.contactConstraints.some((entry) => entry.maintained === true));

  const secondContacts = secondResult.motionPlan.contactEvents;
  assert(secondContacts.some((event) => event.contactType === "ENCLOSURE_CONTACT" && event.eventType === "MAINTAIN"));
  assert(secondContacts.some((event) => event.contactType === "TERMINAL_SEATING" && event.eventType === "TERMINAL" && event.spatialIntent === "heel_cup"));
  assert(secondResult.motionPlan.coordinatedMotionGroups[0].participants.includes("learner:right_foot"));
  assert(secondResult.motionPlan.coordinatedMotionGroups[0].participants.includes("object:shoe_right"));

  for (const plan of [firstResult.motionPlan, secondResult.motionPlan]) {
    const serialized = JSON.stringify(plan);
    assert(!/\b(?:camera|zoom|pan|shot|lens|reframe)\b/i.test(serialized));
    assert(!/openai|leonardo|runway|luma|https?:\/\/|apikey|endpoint|prompt/i.test(serialized));
    assert.strictEqual(plan.networkCalls, 0);
    assert.strictEqual(plan.imageGeneration, false);
    assert.strictEqual(plan.videoGeneration, false);
    assert(plan.attentionIntent.targets.every((target) => Number.isInteger(target.startMs) && Number.isInteger(target.endMs)));
    assert(plan.participantMotions.every((motion) => motion.speedMultiplier === undefined || motion.speedMultiplier <= 1));
    assert.strictEqual(plan.sensoryMotionPolicy.requiredCoordinatedMotionAllowed, true);
  }

  const repeatStep = clone(firstStep);
  repeatStep.teachingStrategy = "DEMONSTRATE_THEN_SLOW";
  const repeatPlan = service.planLessonStep(repeatStep).motionPlan;
  assert.strictEqual(repeatPlan.repetitionPlan.passes.length, 2);
  assert(repeatPlan.totalDurationMs > firstResult.motionPlan.totalDurationMs);
  const policyStep = clone(firstStep);
  policyStep.teachingStrategy = "REPEAT_UNTIL_MASTERY";
  const policyPlan = service.planLessonStep(policyStep).motionPlan;
  assert.strictEqual(policyPlan.repetitionPlan.mode, "POLICY");
  assert.strictEqual(policyPlan.repetitionPlan.maximumStaticPasses, 1);

  const metamorphic = clone(firstStep);
  metamorphic.skillId = "grooming_practice_demo";
  metamorphic.stepId = "metamorphic_step";
  const metamorphicResult = service.planLessonStep(metamorphic);
  assert.strictEqual(metamorphicResult.ok, true);
  assert.deepStrictEqual(metamorphicResult.motionPlan.participantMotions, firstResult.motionPlan.participantMotions);
  assert.deepStrictEqual(metamorphicResult.motionPlan.objectMotions, firstResult.motionPlan.objectMotions);
  assert.deepStrictEqual(metamorphicResult.motionPlan.contactEvents, firstResult.motionPlan.contactEvents);

  const fixtureArtifactsA = buildFixtureArtifacts({ projectRoot });
  const fixtureArtifactsB = buildFixtureArtifacts({ projectRoot });
  assert.deepStrictEqual(fixtureArtifactsA, fixtureArtifactsB);
  fixtureArtifactsA.forEach((fixture) => assert.strictEqual(validateProductionSceneMotionBlueprint(fixture.blueprint).valid, true));
  assert.strictEqual(fixtureArtifactsA[0].blueprint.teachingAction.actionDefinitionId, firstStep.actionDefinitionId);
  assert.strictEqual(fixtureArtifactsA[1].blueprint.teachingAction.actionDefinitionId, secondStep.actionDefinitionId);

  const customBlueprint = motionPlanToProductionBlueprint(firstResult.motionPlan, {
    lessonProductionId: "test_lesson",
    sceneId: "test_scene",
    sceneIndex: 1,
    educationalGoal: "observable_success",
    visualDirection: { cameraIntent: "STATIC", framing: "MEDIUM", educationalFocus: "ACTION", restrainedMotionRequired: true },
    continuityValidated: true,
  });
  assert.strictEqual(customBlueprint.animationExecutionEligible, false);

  const characterLayer = buildBrushHairYimmaCharacterPlan({ projectRoot }).states[3].sceneLayer;
  const characterResult = service.planLessonStep(firstStep, { yimmaCharacterLayer: characterLayer });
  const guideMotion = characterResult.motionPlan.participantMotions.find((motion) => motion.participantType === "YIMMA");
  assert.strictEqual(guideMotion.stateAuthority, "YIMMA_CHARACTER_ENGINE");
  assert.strictEqual(guideMotion.canonicalFingerprint, characterLayer.resolvedState.canonicalFingerprint);
  assert(!Object.prototype.hasOwnProperty.call(guideMotion, "pose"));
  assert(!Object.prototype.hasOwnProperty.call(guideMotion, "expression"));

  const coreDirectory = path.join(projectRoot, "lib/motion-brain");
  const coreSource = fs.readdirSync(coreDirectory).filter((name) => name.endsWith(".js")).sort().map((name) => fs.readFileSync(path.join(coreDirectory, name), "utf8")).join("\n");
  assert(!/brush_hair|put_on_shoes|shoe_foot_entry|hairbrush/i.test(coreSource));
  assert(!/if\s*\([^)]*skillId|switch\s*\([^)]*skillId/i.test(coreSource));
  assert(!/\b(?:camera|zoom|pan|shot|lens|reframe)\b/i.test(coreSource));
  assert(!/openai|leonardo|runway|luma|https?:\/\/|fetch\s*\(|sceneCompositor|sharp\s*\(|generateVideo/i.test(coreSource));
}

module.exports = { runMotionBrainTests };
