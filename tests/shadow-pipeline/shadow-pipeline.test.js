"use strict";

const assert = require("assert");
const crypto = require("crypto");
const fs = require("fs");
const os = require("os");
const path = require("path");
const { validateLessonStep } = require("../../lib/motion-brain/lessonStepValidation");
const { validateMotionPlan } = require("../../lib/motion-brain/motionPlanValidator");
const { createActionOntologyRepository } = require("../../lib/motion-brain/actionOntologyRepository");
const { createMotionBrainService } = require("../../lib/motion-brain/motionBrainService");
const { validateProductionSceneMotionBlueprint } = require("../../lib/production-motion/productionSceneMotionBlueprint");
const { createShadowLessonPipeline, validateLessonContinuity, persistShadowLessonArtifacts, hashArtifactSet } = require("../../lib/shadow-pipeline");

function clone(value) { return JSON.parse(JSON.stringify(value)); }
function fileHash(filePath) { return crypto.createHash("sha256").update(fs.readFileSync(filePath)).digest("hex"); }

function runShadowPipelineTests() {
  const projectRoot = path.resolve(__dirname, "../..");
  let assertionCount = 0;
  function check(value, message) { assertionCount += 1; assert(value, message); }
  function equal(actual, expected, message) { assertionCount += 1; assert.strictEqual(actual, expected, message); }
  function deepEqual(actual, expected, message) { assertionCount += 1; assert.deepStrictEqual(actual, expected, message); }

  const protectedFiles = [
    "server/yimma-os-api/routes.js",
    "lib/production-scene-renderer/productionVisualDirector.js",
    "lib/lesson-production/sceneCompositor.js",
  ].filter((entry) => fs.existsSync(path.join(projectRoot, entry)));
  const protectedBefore = Object.fromEntries(protectedFiles.map((entry) => [entry, fileHash(path.join(projectRoot, entry))]));

  const pipeline = createShadowLessonPipeline({ projectRoot });
  const brushLesson = pipeline.lessonRepository.loadLesson("brush_hair");
  const shoesLesson = pipeline.lessonRepository.loadLesson("put_on_shoes");
  brushLesson.scenes.forEach((scene) => check(validateLessonStep(scene.lessonStep).valid, `${scene.sceneId} LessonStepV1 invalid`));
  shoesLesson.scenes.forEach((scene) => check(validateLessonStep(scene.lessonStep).valid, `${scene.sceneId} LessonStepV1 invalid`));

  const brush = pipeline.runLesson("brush_hair");
  const shoes = pipeline.runLesson("put_on_shoes");
  equal(brush.validation.status, "READY");
  equal(brush.lessonBrainEvidence.producedBy, "lesson_brain_shadow_contract_adapter");
  deepEqual(brush.lessonBrainEvidence.orderedLessonStepIds, brush.scenes.map((scene) => scene.lessonStep.stepId));
  equal(brush.scenes.length, 6);
  equal(brush.validation.completedScenes, 6);
  equal(brush.validation.failedScenes, 0);
  equal(shoes.validation.status, "READY");
  equal(shoes.lessonBrainEvidence.producedBy, "lesson_brain_shadow_contract_adapter");
  equal(shoes.scenes.length, 5);
  equal(shoes.validation.completedScenes, 5);
  equal(shoes.validation.failedScenes, 0);
  deepEqual(brush.scenes.map((scene) => scene.sceneIndex), [1, 2, 3, 4, 5, 6]);
  deepEqual(shoes.scenes.map((scene) => scene.sceneIndex), [1, 2, 3, 4, 5]);

  for (const result of [brush, shoes]) {
    for (const scene of result.scenes) {
      equal(scene.teachingAction.contractName, "TeachingAction");
      check(validateMotionPlan(scene.motionPlan).valid, `${scene.sceneId} MotionPlan invalid`);
      equal(scene.characterLayer.contractName, "ProductionYimmaCharacterLayer");
      equal(scene.characterLayer.productionReadiness, "READY");
      check(scene.motionPlan.participantMotions.some((motion) => motion.participantType === "YIMMA" && motion.stateAuthority === "YIMMA_CHARACTER_ENGINE"), `${scene.sceneId} missing Character Engine integration`);
      equal(scene.visualDirection.contractName, "ShadowProductionVisualDirection");
      equal(scene.visualDirection.producedBy, "existing_director_brain_visual_planning_engines");
      check(Boolean(scene.visualDirection.cameraPlan && scene.visualDirection.compositionPlan && scene.visualDirection.attentionGuidance), `${scene.sceneId} missing Visual Director plans`);
      check(validateProductionSceneMotionBlueprint(scene.productionBlueprint).valid, `${scene.sceneId} production bridge invalid`);
      equal(scene.productionBlueprint.motionBlueprintReady, true);
      const serializedPlan = JSON.stringify(scene.motionPlan);
      check(!/\b(?:camera|zoom|pan|shot|lens|reframe)\b/i.test(serializedPlan), `${scene.sceneId} MotionPlan crossed camera boundary`);
      equal(scene.motionPlan.networkCalls, 0);
      equal(scene.motionPlan.imageGeneration, false);
      equal(scene.motionPlan.videoGeneration, false);
    }
    deepEqual(result.executionCounts, { networkCalls: 0, providerCalls: 0, imageGenerations: 0, videoGenerations: 0, audioGenerations: 0 });
    equal(result.lessonContinuitySummary.status, "READY");
    equal(result.characterContinuitySummary.valid, true);
    equal(result.learnerContinuitySummary.valid, true);
    equal(result.objectContinuitySummary.valid, true);
  }

  equal(new Set(brush.scenes.map((scene) => scene.characterLayer.canonicalFingerprint)).size, 1);
  equal(new Set(brush.scenes.map((scene) => scene.characterLayer.continuityId)).size, 1);
  equal(brush.learnerContinuitySummary.identityId, "generic_stylized_child_v1");
  equal(brush.learnerContinuitySummary.clothing, "canonical_blue_shirt_dark_pants");
  equal(brush.learnerContinuitySummary.hair, "canonical_short_brown");
  equal(brush.learnerContinuitySummary.dominantHand, "right");
  equal(brush.environmentContinuitySummary.environmentId, "bathroom_mirror_counter");
  equal(brush.objectContinuitySummary.assetId, "object_hair_brush_v2");
  equal(brush.teachingProgressionSummary.contactContinuity.valid, true);
  deepEqual(brush.teachingProgressionSummary.stages, ["INTRODUCTION_ORIENTATION", "FIND_ATTEND_TO_BRUSH", "ESTABLISH_TOP_OF_HAIR_CONTACT", "MODEL_DOWNWARD_STROKE", "LEARNER_GUIDED_PRACTICE", "REINFORCEMENT_CELEBRATION"]);

  equal(shoes.learnerContinuitySummary.dominantFoot, "right");
  equal(shoes.objectContinuitySummary.side, "right");
  equal(shoes.objectContinuitySummary.continuityId, "shoe_right_continuity_v1");
  equal(shoes.environmentContinuitySummary.environmentId, "calm_entry_bench");
  deepEqual(shoes.teachingProgressionSummary.stages, ["INTRODUCTION_ORIENTATION", "FIND_ATTEND_TO_RIGHT_SHOE", "STABILIZE_OPENING", "INSERT_AND_SEAT_RIGHT_FOOT", "REINFORCEMENT_CELEBRATION"]);

  const learnerDrift = clone(brush.scenes);
  learnerDrift[4].continuity.learner.clothing = "changed_clothing";
  check(validateLessonContinuity(brushLesson, learnerDrift).errors.includes("LEARNER_CONTINUITY_DRIFT"));
  const objectDrift = clone(brush.scenes);
  objectDrift[3].continuity.primaryObject.assetId = "stale_object_asset";
  check(validateLessonContinuity(brushLesson, objectDrift).errors.includes("OBJECT_CONTINUITY_DRIFT"));
  const contactDrift = clone(brush.scenes);
  contactDrift[3].lessonStep.startState.contact = "lost";
  check(validateLessonContinuity(brushLesson, contactDrift).errors.includes("REQUIRED_CONTACT_CONTINUITY_BROKEN"));
  const shoeSideDrift = clone(shoes.scenes);
  shoeSideDrift[2].continuity.primaryObject.side = "left";
  check(validateLessonContinuity(shoesLesson, shoeSideDrift).errors.includes("OBJECT_CONTINUITY_DRIFT"));

  const controlledRepository = createActionOntologyRepository({ projectRoot, ontologyDirectory: "data/shadow-pipeline-fixtures/action-ontology" });
  const controlledDefinitions = controlledRepository.loadDefinitions();
  equal(controlledDefinitions.length, 7);
  controlledDefinitions.forEach((definition) => {
    equal(definition.approvalStatus, "APPROVED");
    equal(definition.productionEligible, true);
    equal(definition.approvalProvenance.source, "CONTROLLED_SHADOW_TEST_FIXTURE");
    equal(definition.approvalProvenance.approvedBy, null);
    equal(definition.approvalProvenance.approvedAt, null);
  });
  const productionRepository = createActionOntologyRepository({ projectRoot });
  const productionDefinitions = productionRepository.loadDefinitions();
  equal(productionDefinitions.length, 6);
  const brushProductionDefinitions = productionDefinitions.filter((definition) => definition.applicableSkillIds.includes("brush_hair"));
  equal(brushProductionDefinitions.length, 5);
  brushProductionDefinitions.forEach((definition) => {
    equal(definition.approvalStatus, "APPROVED");
    equal(definition.productionEligible, true);
    equal(definition.approval.approvedByType, "PRODUCT_OWNER");
  });
  const shoeFoundation = productionDefinitions.find((definition) => definition.actionDefinitionId === "shoe_foot_entry");
  equal(shoeFoundation.approvalStatus, "DRAFT");
  equal(shoeFoundation.productionEligible, false);
  equal(shoeFoundation.approvalProvenance.approvedBy, null);
  equal(shoeFoundation.approvalProvenance.approvedAt, null);
  const productionService = createMotionBrainService({ repository: productionRepository });
  equal(productionService.planLessonStep(brushLesson.scenes[3].lessonStep).ok, true);
  equal(productionService.planLessonStep(shoesLesson.scenes[3].lessonStep).code, "MOTION_ACTION_NOT_APPROVED");

  const tempRoot = fs.mkdtempSync(path.join(os.tmpdir(), "yimma-shadow-ontology-"));
  try {
    const ineligible = clone(controlledDefinitions.find((definition) => definition.actionDefinitionId === "routine_orientation"));
    ineligible.productionEligible = false;
    fs.writeFileSync(path.join(tempRoot, "ineligible.json"), `${JSON.stringify(ineligible, null, 2)}\n`);
    const ineligibleService = createMotionBrainService({ repository: createActionOntologyRepository({ projectRoot, ontologyDirectory: tempRoot }) });
    equal(ineligibleService.planLessonStep(brushLesson.scenes[0].lessonStep).code, "MOTION_ACTION_NOT_PRODUCTION_ELIGIBLE");
  } finally {
    fs.rmSync(tempRoot, { recursive: true, force: true });
  }

  const unknown = clone(brushLesson.scenes[0].lessonStep);
  unknown.actionDefinitionId = "unknown_action_definition";
  equal(pipeline.motionBrain.planLessonStep(unknown).code, "MOTION_ACTION_DEFINITION_NOT_FOUND");
  const baseline = pipeline.motionBrain.planLessonStep(brushLesson.scenes[0].lessonStep);
  const relabeled = clone(brushLesson.scenes[0].lessonStep);
  relabeled.goalLabel = "display text must not control motion";
  const relabeledResult = pipeline.motionBrain.planLessonStep(relabeled);
  deepEqual(relabeledResult.motionPlan.participantMotions, baseline.motionPlan.participantMotions);
  deepEqual(relabeledResult.motionPlan.objectMotions, baseline.motionPlan.objectMotions);
  const reskilled = clone(brushLesson.scenes[0].lessonStep);
  reskilled.skillId = "unrelated_skill_label";
  const reskilledResult = pipeline.motionBrain.planLessonStep(reskilled);
  equal(reskilledResult.ok, true);
  deepEqual(reskilledResult.motionPlan.participantMotions, baseline.motionPlan.participantMotions);
  deepEqual(reskilledResult.motionPlan.objectMotions, baseline.motionPlan.objectMotions);

  const motionBrainSource = fs.readdirSync(path.join(projectRoot, "lib/motion-brain")).filter((name) => name.endsWith(".js")).sort().map((name) => fs.readFileSync(path.join(projectRoot, "lib/motion-brain", name), "utf8")).join("\n");
  const shadowSource = fs.readdirSync(path.join(projectRoot, "lib/shadow-pipeline")).filter((name) => name.endsWith(".js")).sort().map((name) => fs.readFileSync(path.join(projectRoot, "lib/shadow-pipeline", name), "utf8")).join("\n");
  check(!/brush_hair|put_on_shoes|shoe_foot_entry|hairbrush/i.test(motionBrainSource), "Motion Brain contains skill-specific branching/data");
  check(!/if\s*\([^)]*skillId|switch\s*\([^)]*skillId/i.test(motionBrainSource), "Motion Brain branches on skillId");
  check(!/brush_hair|put_on_shoes|shoe_foot_entry|hairbrush/i.test(shadowSource), "Generic shadow pipeline contains lesson-specific branching/data");
  check(!/\b(?:camera|zoom|pan|shot|lens|reframe)\b/i.test(motionBrainSource), "Motion Brain contains camera implementation");
  check(!/openai|leonardo|runway|luma|https?:\/\/|fetch\s*\(|sceneCompositor|sharp\s*\(|generateVideo|generateAudio/i.test(shadowSource), "Shadow pipeline contains provider/media execution");

  const firstBrushArtifacts = persistShadowLessonArtifacts(brush, { projectRoot, lessonKey: "brush_hair" });
  const firstShoesArtifacts = persistShadowLessonArtifacts(shoes, { projectRoot, lessonKey: "put_on_shoes" });
  const secondBrush = pipeline.runLesson("brush_hair");
  const secondShoes = pipeline.runLesson("put_on_shoes");
  const secondBrushArtifacts = persistShadowLessonArtifacts(secondBrush, { projectRoot, lessonKey: "brush_hair" });
  const secondShoesArtifacts = persistShadowLessonArtifacts(secondShoes, { projectRoot, lessonKey: "put_on_shoes" });
  deepEqual(secondBrush, brush);
  deepEqual(secondShoes, shoes);
  deepEqual(secondBrushArtifacts, firstBrushArtifacts);
  deepEqual(secondShoesArtifacts, firstShoesArtifacts);
  equal(hashArtifactSet(firstBrushArtifacts), hashArtifactSet(secondBrushArtifacts));
  equal(hashArtifactSet(firstShoesArtifacts), hashArtifactSet(secondShoesArtifacts));
  equal(firstBrushArtifacts.length, 37);
  equal(firstShoesArtifacts.length, 31);

  const motionPlanArtifactPaths = [...firstBrushArtifacts, ...firstShoesArtifacts].filter((artifact) => artifact.path.endsWith("motion_plan.json"));
  motionPlanArtifactPaths.forEach((artifact) => check(!/\b(?:camera|zoom|pan|shot|lens|reframe)\b/i.test(fs.readFileSync(path.join(projectRoot, artifact.path), "utf8")), `${artifact.path} contains camera implementation`));
  for (const [entry, digest] of Object.entries(protectedBefore)) equal(fileHash(path.join(projectRoot, entry)), digest, `${entry} changed during shadow execution`);

  return {
    assertionCount,
    brushHair: { status: brush.validation.status, completedScenes: 6, failedScenes: 0, artifactSetSha256: hashArtifactSet(firstBrushArtifacts) },
    putOnShoes: { status: shoes.validation.status, completedScenes: 5, failedScenes: 0, artifactSetSha256: hashArtifactSet(firstShoesArtifacts) },
  };
}

module.exports = { runShadowPipelineTests };
