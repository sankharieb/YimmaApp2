"use strict";

const assert = require("assert");
const fs = require("fs");
const path = require("path");
const { createActionOntologyRepository } = require("../../lib/motion-brain/actionOntologyRepository");
const { createStudioAssetRegistry } = require("../../lib/yimma-studio/asset-registry");
const { createShadowLessonPipeline } = require("../../lib/shadow-pipeline");
const { createProductionLessonReadinessGate } = require("../../lib/production-readiness");

function clone(value) { return JSON.parse(JSON.stringify(value)); }

function runProductionReadinessTests() {
  const projectRoot = path.resolve(__dirname, "../..");
  let assertionCount = 0;
  function check(value, message) { assertionCount += 1; assert(value, message); }
  function equal(actual, expected, message) { assertionCount += 1; assert.strictEqual(actual, expected, message); }
  function deepEqual(actual, expected, message) { assertionCount += 1; assert.deepStrictEqual(actual, expected, message); }

  const pipeline = createShadowLessonPipeline({ projectRoot });
  const ontologyRepository = createActionOntologyRepository({ projectRoot });
  const assetRegistry = createStudioAssetRegistry({ projectRoot });
  const gate = createProductionLessonReadinessGate({ projectRoot, ontologyRepository, assetRegistry });
  const brushLesson = pipeline.lessonRepository.loadLesson("brush_hair");
  const shoesLesson = pipeline.lessonRepository.loadLesson("put_on_shoes");
  const brushPipeline = pipeline.runLesson("brush_hair");
  const shoesPipeline = pipeline.runLesson("put_on_shoes");

  function evaluate(lessonDefinition, pipelineResult, overrides = {}, selectedGate = gate) {
    return selectedGate.evaluate({ lessonDefinition, pipelineResult, artifactOrigin: "SHADOW", approvedProductionFrames: [], productionMediaArtifacts: [], evaluatedAt: "2026-08-09T18:30:00.000Z", ...overrides });
  }
  function checkById(result, id) { return result.checks.find((entry) => entry.id === id); }

  const brush = evaluate(brushLesson, brushPipeline);
  equal(brush.readinessStatus, "MEDIA_INPUT_READY");
  equal(brush.lessonLogicReady, true);
  equal(brush.mediaInputReady, true);
  equal(brush.animationExecutionEligible, false);
  deepEqual(brush.blockers, ["APPROVED_PRODUCTION_FRAME_REQUIRED"]);
  equal(brush.nextStep, "CREATE_AND_APPROVE_PRODUCTION_FRAMES");
  equal(brush.artifactEvidence.origin, "SHADOW");
  equal(brush.artifactEvidence.productionMediaProduced, false);
  equal(brush.scope.clinicalCertification, false);
  equal(checkById(brush, "LESSON_STRUCTURE").details.actualSceneCount, 6);
  equal(checkById(brush, "ACTION_ONTOLOGY").details.actionDefinitions.length, 5);
  check(checkById(brush, "ACTION_ONTOLOGY").details.actionDefinitions.every((entry) => entry.approvalStatus === "APPROVED" && entry.productionEligible === true));
  equal(checkById(brush, "MOTION_PLANS").passed, true);
  equal(checkById(brush, "PRODUCTION_MOTION_BLUEPRINTS").passed, true);
  equal(checkById(brush, "SENSORY_POLICY").passed, true);
  equal(checkById(brush, "ARCHITECTURE_BOUNDARIES").passed, true);
  equal(checkById(brush, "MEDIA_INPUT_REFERENCES").passed, true);
  equal(checkById(brush, "APPROVED_PRODUCTION_FRAMES").passed, false);
  check(checkById(brush, "APPROVED_PRODUCTION_FRAMES").details.scenes.every((entry) => entry.animationSourceEligible === false));

  const shoes = evaluate(shoesLesson, shoesPipeline);
  equal(shoes.readinessStatus, "BLOCKED");
  equal(shoes.lessonLogicReady, false);
  equal(shoes.mediaInputReady, false);
  equal(shoes.animationExecutionEligible, false);
  check(shoes.blockers.includes("MOTION_ACTION_NOT_APPROVED"));
  check(shoes.blockers.includes("MOTION_ACTION_DEFINITION_NOT_FOUND"));
  check(shoes.blockers.includes("MOTION_ACTION_SKILL_INCOMPATIBLE"));
  equal(shoes.nextStep, "RESOLVE_LESSON_LOGIC_BLOCKERS");
  equal(checkById(shoes, "MEDIA_INPUT_REFERENCES").passed, false);

  const rawDefinitions = ontologyRepository.loadDefinitions();
  const rawById = new Map(rawDefinitions.map((definition) => [definition.actionDefinitionId, definition]));
  function rawRepository(transform = (definition) => definition) {
    return { getActionDefinition(id) { const found = rawById.get(id); return found ? clone(transform(clone(found), id)) : null; } };
  }
  function gateWithRepository(repository) { return createProductionLessonReadinessGate({ projectRoot, ontologyRepository: repository, assetRegistry }); }

  const unapprovedGate = gateWithRepository(rawRepository((definition, id) => id === "routine_orientation" ? { ...definition, approvalStatus: "DRAFT" } : definition));
  const unapproved = evaluate(brushLesson, brushPipeline, {}, unapprovedGate);
  equal(unapproved.lessonLogicReady, false);
  check(unapproved.blockers.includes("MOTION_ACTION_NOT_APPROVED"));

  const ineligibleGate = gateWithRepository(rawRepository((definition, id) => id === "routine_orientation" ? { ...definition, productionEligible: false } : definition));
  const ineligible = evaluate(brushLesson, brushPipeline, {}, ineligibleGate);
  equal(ineligible.lessonLogicReady, false);
  check(ineligible.blockers.includes("MOTION_ACTION_NOT_PRODUCTION_ELIGIBLE"));

  const missingMotionPipeline = clone(brushPipeline);
  delete missingMotionPipeline.scenes[2].motionPlan;
  const missingMotion = evaluate(brushLesson, missingMotionPipeline);
  equal(checkById(missingMotion, "MOTION_PLANS").passed, false);
  check(missingMotion.blockers.includes("MOTION_PLAN_MISSING"));

  const invalidMotionPipeline = clone(brushPipeline);
  invalidMotionPipeline.scenes[2].motionPlan.contractName = "InvalidMotionPlan";
  const invalidMotion = evaluate(brushLesson, invalidMotionPipeline);
  equal(checkById(invalidMotion, "MOTION_PLANS").passed, false);
  check(invalidMotion.blockers.includes("MOTION_PLAN_INVALID"));

  const characterDrift = clone(brushPipeline);
  characterDrift.characterContinuitySummary.valid = false;
  characterDrift.scenes[3].characterLayer.canonicalFingerprint = "drifted";
  check(evaluate(brushLesson, characterDrift).blockers.includes("CHARACTER_CONTINUITY_FAILED"));
  const learnerDrift = clone(brushPipeline);
  learnerDrift.learnerContinuitySummary.valid = false;
  check(evaluate(brushLesson, learnerDrift).blockers.includes("LEARNER_CONTINUITY_FAILED"));
  const objectDrift = clone(brushPipeline);
  objectDrift.objectContinuitySummary.valid = false;
  check(evaluate(brushLesson, objectDrift).blockers.includes("OBJECT_CONTINUITY_FAILED"));
  const contactDrift = clone(brushPipeline);
  contactDrift.teachingProgressionSummary.contactContinuity.valid = false;
  check(evaluate(brushLesson, contactDrift).blockers.includes("REQUIRED_CONTACT_CONTINUITY_FAILED"));

  const blueprintBlocked = clone(brushPipeline);
  blueprintBlocked.scenes[1].productionBlueprint.motionBlueprintReady = false;
  check(evaluate(brushLesson, blueprintBlocked).blockers.includes("PRODUCTION_MOTION_BLUEPRINT_NOT_READY"));
  const sensoryBlocked = clone(brushPipeline);
  delete sensoryBlocked.scenes[1].motionPlan.sensoryMotionPolicy.corrections;
  check(evaluate(brushLesson, sensoryBlocked).blockers.includes("SENSORY_POLICY_FAILED"));
  const architectureBlocked = clone(brushPipeline);
  architectureBlocked.scenes[0].motionPlan.camera = { intent: "FORBIDDEN" };
  check(evaluate(brushLesson, architectureBlocked).blockers.includes("ARCHITECTURE_BOUNDARY_FAILED"));

  const missingMediaLesson = clone(brushLesson);
  missingMediaLesson.mediaRequirements.push({ role: "REQUIRED_TEST_REFERENCE", assetId: "missing_production_reference" });
  const missingMedia = evaluate(missingMediaLesson, brushPipeline);
  equal(missingMedia.lessonLogicReady, true);
  equal(missingMedia.mediaInputReady, false);
  equal(missingMedia.readinessStatus, "LESSON_LOGIC_READY");
  check(missingMedia.blockers.includes("PRODUCTION_MEDIA_REFERENCE_REQUIRED"));

  const masquerade = evaluate(brushLesson, brushPipeline, { productionMediaArtifacts: [{ artifactId: "shadow_claimed_as_production" }] });
  equal(masquerade.lessonLogicReady, false);
  check(masquerade.blockers.includes("SHADOW_ARTIFACT_CANNOT_MASQUERADE_AS_PRODUCTION_MEDIA"));

  const approvedFrames = brushPipeline.scenes.map((scene) => ({ sceneId: scene.sceneId, approvedFrameId: `approved_${scene.sceneId}`, approvalState: "APPROVED", animationSourceEligible: true }));
  const animationReady = evaluate(brushLesson, brushPipeline, { approvedProductionFrames: approvedFrames });
  equal(animationReady.readinessStatus, "ANIMATION_EXECUTION_READY");
  equal(animationReady.animationExecutionEligible, true);
  equal(animationReady.nextStep, "READY_FOR_ANIMATION_EXECUTION");

  const independent = evaluate(brushLesson, brushPipeline);
  equal(independent.lessonLogicReady, true);
  equal(independent.animationExecutionEligible, false);

  const generalizedLesson = clone(brushLesson);
  generalizedLesson.skillId = "alternate_declarative_skill";
  const generalizedPipeline = clone(brushPipeline);
  generalizedPipeline.skillId = "alternate_declarative_skill";
  const wildcardRepository = rawRepository((definition) => ({ ...definition, applicableSkillIds: ["*"] }));
  const generalized = evaluate(generalizedLesson, generalizedPipeline, {}, gateWithRepository(wildcardRepository));
  equal(generalized.readinessStatus, brush.readinessStatus);
  equal(generalized.lessonLogicReady, brush.lessonLogicReady);

  const first = evaluate(brushLesson, brushPipeline, { evaluatedAt: "2026-08-09T18:30:00.000Z" });
  const second = evaluate(brushLesson, brushPipeline, { evaluatedAt: "2026-08-09T18:31:00.000Z" });
  delete first.evaluatedAt;
  delete second.evaluatedAt;
  deepEqual(first, second);

  deepEqual(brush.executionCounts, { networkCalls: 0, providerCalls: 0, imageGenerations: 0, videoGenerations: 0, audioGenerations: 0 });
  const genericSource = fs.readdirSync(path.join(projectRoot, "lib/production-readiness")).filter((name) => name.endsWith(".js")).map((name) => fs.readFileSync(path.join(projectRoot, "lib/production-readiness", name), "utf8")).join("\n");
  check(!/brush_hair|put_on_shoes|hairbrush|shoe_right/i.test(genericSource));
  check(!/openai|leonardo|runway|luma|https?:\/\/|fetch\s*\(|generateVideo|generateAudio|sharp\s*\(/i.test(genericSource));

  return { assertionCount, brushHairStatus: brush.readinessStatus, putOnShoesStatus: shoes.readinessStatus };
}

module.exports = { runProductionReadinessTests };
