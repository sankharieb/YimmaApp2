"use strict";

const assert = require("assert");
const fs = require("fs");
const path = require("path");
const { prepareBrushHairProductionMotion } = require("../../lib/production-motion/brushHairMotionPreparation");
const { validateProductionSceneMotionBlueprint, findForbiddenFields } = require("../../lib/production-motion/productionSceneMotionBlueprint");
const { validateProductionLessonVideoContinuityState } = require("../../lib/production-motion/productionLessonVideoContinuityState");
const { createYimmaCharacterState } = require("../../lib/yimma-character-engine/yimmaCharacterState");
const { BRUSH_HAIR_STATE_SPECS, CONTINUITY_ID } = require("../../lib/yimma-character-engine/brushHairCharacterPlan");
const { buildBrushHairScene3ProductionRequest } = require("../../lib/production-scene-renderer/brushHairScene3Request");
const { createProductionSceneReferenceResolver } = require("../../lib/production-scene-renderer/productionSceneReferenceResolver");
const { createProductionSceneRenderer } = require("../../lib/production-scene-renderer/productionSceneRenderer");

function runProductionMotionBlueprintTests() {
  const projectRoot = path.resolve(__dirname, "../..");
  const first = prepareBrushHairProductionMotion({ projectRoot });
  const second = prepareBrushHairProductionMotion({ projectRoot });
  assert.deepStrictEqual(first, second, "motion preparation must be deterministic");
  assert.strictEqual(first.sourceLessonPackage.contractType, "ProductionLessonPackage");
  assert.strictEqual(first.sourceLessonPackage.lessonPackageId, "marcus_child_brush_hair_lesson_package_1786208888358");
  assert.strictEqual(first.scenePreparations.length, 6);
  assert.deepStrictEqual(first.motionBlueprintReadyScenes, [1, 2, 3, 4, 5, 6]);
  assert.deepStrictEqual(first.animationExecutionEligibleScenes, []);
  assert.deepStrictEqual(first.motionSynthesisRequiredScenes, [2, 3, 4, 5, 6]);
  assert.strictEqual(first.networkCalls, 0);
  assert.strictEqual(first.imageGeneration, false);
  assert.strictEqual(first.videoGeneration, false);
  assert.deepStrictEqual(first.sourceCharacterPlan.verifiedSceneMappings, [1, 2, 3, 4, 6]);
  assert(Object.values(first.continuityValidation).every(Boolean));

  const layers = first.scenePreparations.map((entry) => entry.characterLayer);
  const fingerprint = layers[0].canonicalFingerprint;
  assert(layers.every((layer, index) => layer.contractName === "ProductionYimmaCharacterLayer" && layer.sceneIndex === index + 1));
  assert(layers.every((layer) => layer.canonicalFingerprint === fingerprint));
  assert(layers.every((layer) => layer.continuityId === CONTINUITY_ID));
  assert(layers.every((layer) => layer.productionReadiness === "READY"));
  assert(layers.every((layer) => layer.characterDefinitionVersion === "1.0.0"));
  assert(layers.every((layer) => layer.pose?.assetId && layer.expression?.assetId && layer.identityEvidence?.assetId));
  assert.strictEqual(layers[4].role, "OBSERVER");
  assert.strictEqual(layers[4].action, "OBSERVE_ACTION");
  assert.strictEqual(first.scenePreparations[4].motionBlueprint.teachingAction.actionType, "guided_practice");

  const blueprints = first.scenePreparations.map((entry) => entry.motionBlueprint);
  blueprints.forEach((blueprint) => {
    assert.strictEqual(validateProductionSceneMotionBlueprint(blueprint).valid, true);
    assert.deepStrictEqual(findForbiddenFields(blueprint), []);
    assert.strictEqual(blueprint.motionBlueprintReady, true);
    assert.strictEqual(blueprint.animationExecutionEligible, false);
    assert.strictEqual(blueprint.approvedProductionFrameId, null);
    assert.strictEqual(blueprint.networkCalls, 0);
    assert.strictEqual(blueprint.imageGeneration, false);
    assert.strictEqual(blueprint.videoGeneration, false);
  });

  const scene3 = blueprints[2];
  const scene4 = blueprints[3];
  const scene3Learner = scene3.characters.find((entry) => entry.characterId === "learner");
  const scene4Learner = scene4.characters.find((entry) => entry.characterId === "learner");
  const scene3Brush = scene3.objects[0];
  const scene4Brush = scene4.objects[0];
  assert.strictEqual(scene3Learner.motionIntent, "HOLD_BRUSH_AT_HAIR");
  assert.strictEqual(scene3Learner.actorAttachment, "LEARNER_RIGHT_HAND");
  assert.strictEqual(scene3Learner.targetContact, "LEARNER_HAIR_TOP");
  assert.strictEqual(scene3Learner.contactMaintained, true);
  assert.strictEqual(scene4Learner.motionIntent, "BRUSH_DOWNWARD");
  assert.strictEqual(scene4Learner.actorAttachment, scene3Learner.actorAttachment);
  assert.strictEqual(scene4Learner.contactMaintained, true);
  assert.strictEqual(scene3Brush.continuityId, scene4Brush.continuityId);
  assert.strictEqual(scene3Brush.assetId, "object_hair_brush_v2");
  assert.strictEqual(scene4Brush.assetId, scene3Brush.assetId);
  assert.strictEqual(scene4Brush.startPositionIntent, "BRISTLES_CONTACT_TOP_OF_HAIR");
  assert.strictEqual(scene4Brush.endPositionIntent, "BRISTLES_CONTACT_LOWER_HAIR");
  assert.strictEqual(scene4.transitions.incoming.intent, "CONTINUOUS_ACTION");
  assert.strictEqual(scene3.transitions.outgoing.intent, "CONTINUOUS_ACTION");
  assert.strictEqual(scene4.characters[0].motionIntent, "BRUSH_HAIR_DOWNWARD_STROKE");
  assert.strictEqual(scene3.camera.intent, "REFRAME_TO_CONTACT");
  assert.strictEqual(scene4.camera.intent, "FOLLOW_ACTION");

  const continuity = first.videoContinuity;
  assert.strictEqual(validateProductionLessonVideoContinuityState(continuity).valid, true);
  assert(continuity.scenes.every((scene) => scene.yimmaContinuityId === CONTINUITY_ID));
  assert(continuity.scenes.every((scene) => scene.learnerContinuityId === continuity.scenes[0].learnerContinuityId));
  assert(continuity.scenes.every((scene) => scene.hairbrushContinuityId === continuity.scenes[0].hairbrushContinuityId));
  assert(continuity.scenes.every((scene) => scene.hairbrushAssetId === "object_hair_brush_v2"));
  const drifted = JSON.parse(JSON.stringify(continuity));
  drifted.scenes[3].hairbrushAssetId = "stale_hairbrush";
  assert(validateProductionLessonVideoContinuityState(drifted).errors.some((error) => error.includes("VIDEO_CONTINUITY_DRIFT:hairbrushAssetId")));

  const rendererSource = fs.readFileSync(path.join(projectRoot, "lib/production-scene-renderer/productionSceneRenderer.js"), "utf8");
  assert(!rendererSource.includes("resolvePose("), "renderer must not duplicate Character Engine pose selection");
  const motionSource = fs.readdirSync(path.join(projectRoot, "lib/production-motion")).map((name) => fs.readFileSync(path.join(projectRoot, "lib/production-motion", name), "utf8")).join("\n");
  assert(!/sceneCompositor|sharp\s*\(|generateVideo|https?:\/\/|fetch\s*\(/i.test(motionSource));

  const request = buildBrushHairScene3ProductionRequest({ createdAt: "2026-01-01T00:00:00.000Z" });
  const resolution = createProductionSceneReferenceResolver({ projectRoot }).resolveProductionSceneReferences(request);
  assert.strictEqual(resolution.ok, true);
  const spec = BRUSH_HAIR_STATE_SPECS[2];
  const characterState = createYimmaCharacterState({ stateId: "renderer_shadow_scene_3", continuityId: CONTINUITY_ID, ...spec });
  const prepared = createProductionSceneRenderer({ projectRoot }).prepareSceneExecution(resolution.resolvedRequest, resolution.referencePackage, { now: "2026-01-01T00:00:00.000Z", yimmaCharacterState: characterState });
  assert.strictEqual(prepared.ok, true);
  assert.strictEqual(prepared.yimmaCharacterLayer.pose.assetId, "pose_brush_hair_v1");
  assert.strictEqual(prepared.executionRequest.characterStateAuthority, "YIMMA_CHARACTER_ENGINE");
  assert.strictEqual(prepared.executionRequest.characterLayers.yimma.pose.assetId, "pose_brush_hair_v1");
}

module.exports = { runProductionMotionBlueprintTests };
