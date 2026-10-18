"use strict";

const fs = require("fs");
const path = require("path");
const crypto = require("crypto");
const { createStudioAssetRegistry } = require("../yimma-studio/asset-registry");
const { createYimmaCharacterEngine } = require("../yimma-character-engine/yimmaCharacterEngine");
const { createYimmaCharacterState } = require("../yimma-character-engine/yimmaCharacterState");
const { BRUSH_HAIR_STATE_SPECS, CONTINUITY_ID } = require("../yimma-character-engine/brushHairCharacterPlan");
const { bindProductionYimmaCharacterLayer, resolveProductionYimmaCharacterLayer } = require("../production-scene-renderer/productionYimmaCharacterIntegration");
const { buildProductionSceneMotionBlueprint } = require("./productionSceneMotionBlueprint");
const { createProductionSceneTransitionIntent } = require("./productionSceneTransitionIntent");
const { buildProductionLessonVideoContinuityState, stableStringify } = require("./productionLessonVideoContinuityState");

const DEFAULT_PACKAGE_PATH = "data/lesson-composer/packages/marcus_child.json";
const DEFAULT_CHARACTER_PLAN_PATH = "data/yimma-character-engine/brush_hair_yimma_character_plan_v1.json";
const DEFAULT_OUTPUT_PATH = "data/yimma-character-engine/brush_hair_production_motion_blueprint_v1.json";
const LEARNER_CONTINUITY_ID = "learner_continuity_generic_stylized_child_v1";
const HAIRBRUSH_CONTINUITY_ID = "hairbrush_continuity_v1";
const ENVIRONMENT_CONTINUITY_ID = "bathroom_continuity_v1";

const SCENE_TIMING = Object.freeze({
  1: { sceneDurationMs: 6000, introHoldMs: 1200, actionStartMs: 1200, actionDurationMs: 2800, reinforcementHoldMs: 1500, transitionDurationMs: 500 },
  2: { sceneDurationMs: 7000, introHoldMs: 900, actionStartMs: 900, actionDurationMs: 4000, reinforcementHoldMs: 1500, transitionDurationMs: 600 },
  3: { sceneDurationMs: 8000, introHoldMs: 1000, actionStartMs: 1000, actionDurationMs: 4500, reinforcementHoldMs: 1800, transitionDurationMs: 700 },
  4: { sceneDurationMs: 9000, introHoldMs: 800, actionStartMs: 800, actionDurationMs: 6000, reinforcementHoldMs: 1500, transitionDurationMs: 700 },
  5: { sceneDurationMs: 10000, introHoldMs: 800, actionStartMs: 800, actionDurationMs: 7000, reinforcementHoldMs: 1500, transitionDurationMs: 700 },
  6: { sceneDurationMs: 8000, introHoldMs: 800, actionStartMs: 800, actionDurationMs: 4200, reinforcementHoldMs: 2300, transitionDurationMs: 700 },
});

const SCENE_MOTION = Object.freeze({
  1: { learnerAction: "ORIENT_TO_LESSON", learnerStart: "NEUTRAL", learnerEnd: "ATTENDING", brushStart: "VISIBLE_ON_COUNTER", brushEnd: "VISIBLE_ON_COUNTER", attachment: null, contact: null, maintained: false, camera: "STATIC", narrationRelationship: "BEFORE_AND_DURING", narrationStartMs: 300, narrationEndMs: 3000, transition: "SOFT_CUT", headMotion: "LOOK_TO_LEARNER", armMotion: "REST", handMotion: "REST" },
  2: { learnerAction: "REACH_FOR_BRUSH", learnerStart: "ATTENDING", learnerEnd: "BRUSH_IDENTIFIED", brushStart: "VISIBLE_ON_COUNTER", brushEnd: "SELECTED_ON_COUNTER", attachment: null, contact: null, maintained: false, camera: "STATIC", narrationRelationship: "BEFORE_ACTION", narrationStartMs: 300, narrationEndMs: 2500, transition: "MATCH_ACTION", headMotion: "LOOK_TO_HAIRBRUSH", armMotion: "POINT_TO_OBJECT", handMotion: "POINT" },
  3: { learnerAction: "HOLD_BRUSH_AT_HAIR", learnerStart: "BRUSH_IDENTIFIED", learnerEnd: "BRUSH_AT_TOP_OF_HAIR", brushStart: "COUNTER_OR_HAND_REACH", brushEnd: "BRISTLES_CONTACT_TOP_OF_HAIR", attachment: "LEARNER_RIGHT_HAND", contact: "LEARNER_HAIR_TOP", maintained: true, camera: "REFRAME_TO_CONTACT", narrationRelationship: "BEFORE_AND_DURING", narrationStartMs: 300, narrationEndMs: 4200, transition: "CONTINUOUS_ACTION", headMotion: "TRACK_CONTACT_ZONE", armMotion: "SUPPORTIVE_DEMONSTRATION", handMotion: "BRUSH_START_GESTURE" },
  4: { learnerAction: "BRUSH_DOWNWARD", learnerStart: "BRUSH_AT_TOP_OF_HAIR", learnerEnd: "BRUSH_AT_LOWER_HAIR", brushStart: "BRISTLES_CONTACT_TOP_OF_HAIR", brushEnd: "BRISTLES_CONTACT_LOWER_HAIR", attachment: "LEARNER_RIGHT_HAND", contact: "LEARNER_HAIR", maintained: true, camera: "FOLLOW_ACTION", narrationRelationship: "DURING_ACTION", narrationStartMs: 900, narrationEndMs: 5200, transition: "SOFT_CUT", headMotion: "TRACK_DOWNWARD_STROKE", armMotion: "SUPPORTIVE_DEMONSTRATION", handMotion: "DOWNWARD_STROKE" },
  5: { learnerAction: "REPEAT_BRUSHING", learnerStart: "SUPPORTED_TURN", learnerEnd: "PRACTICE_STROKE_COMPLETE", brushStart: "HELD_AT_HAIR", brushEnd: "HELD_AT_LOWER_HAIR", attachment: "LEARNER_RIGHT_HAND", contact: "LEARNER_HAIR", maintained: true, camera: "FOLLOW_ACTION", narrationRelationship: "BEFORE_AND_DURING", narrationStartMs: 300, narrationEndMs: 6000, transition: "HOLD_AND_CUT", headMotion: "OBSERVE_LEARNER_ACTION", armMotion: "REST_SUPPORTIVELY", handMotion: "NO_YIMMA_CONTACT" },
  6: { learnerAction: "CHECK_RESULT", learnerStart: "PRACTICE_STROKE_COMPLETE", learnerEnd: "RESULT_ACKNOWLEDGED", brushStart: "HELD_AFTER_BRUSHING", brushEnd: "VISIBLE_AT_REST", attachment: "LEARNER_RIGHT_HAND", contact: null, maintained: false, camera: "REFRAME_TO_RESULT", narrationRelationship: "AFTER_ACTION", narrationStartMs: 1200, narrationEndMs: 5000, transition: "HOLD_AND_CUT", headMotion: "LOOK_TO_LEARNER", armMotion: "CELEBRATE", handMotion: "CELEBRATION_GESTURE" },
});

function clone(value) {
  return JSON.parse(JSON.stringify(value));
}

function loadLatestProductionLessonPackage(projectRoot, relativePath = DEFAULT_PACKAGE_PATH) {
  const source = JSON.parse(fs.readFileSync(path.resolve(projectRoot, relativePath), "utf8"));
  const candidates = (source.packages || []).filter((item) => item.contractType === "ProductionLessonPackage" && item.skillId === "brush_hair" && item.sceneCount === 6);
  candidates.sort((a, b) => a.lessonPackageId.localeCompare(b.lessonPackageId));
  if (!candidates.length) throw new Error("BRUSH_HAIR_PRODUCTION_LESSON_PACKAGE_NOT_FOUND");
  return clone(candidates[candidates.length - 1]);
}

function selectStudioAsset(registry, category, semanticName, learnerPackId = null) {
  const candidates = registry.loadRegistry().assets.filter((asset) => asset.category === category && asset.semanticName === semanticName && (!learnerPackId || asset.learnerPackId === learnerPackId) && asset.editoriallyApproved && asset.technicallyUsable && asset.productionEligible);
  candidates.sort((a, b) => Boolean(b.preferred) - Boolean(a.preferred) || Number(b.version || 0) - Number(a.version || 0) || a.assetId.localeCompare(b.assetId));
  if (!candidates.length) throw new Error(`PRODUCTION_ASSET_NOT_FOUND:${category}:${semanticName}`);
  const asset = candidates[0];
  return { assetId: asset.assetId, semanticName: asset.semanticName, category: asset.category, version: asset.version, path: asset.path, sha256: asset.sha256, preferred: asset.preferred, productionEligible: asset.productionEligible };
}

function characterStateSpecForScene(sceneIndex) {
  if (sceneIndex !== 5) return BRUSH_HAIR_STATE_SPECS[sceneIndex - 1];
  return { key: "LEARNER_PRACTICE_SUPPORT", role: "OBSERVER", action: "OBSERVE_ACTION", actionPhase: "SUPPORTED_PRACTICE", pose: "look_right", expression: "encouraging", orientation: "THREE_QUARTER_RIGHT", attentionTarget: "learner_hair", interactionTarget: "learner_practice", screenPosition: { anchor: "RIGHT", x: 0.82, y: 0.68 }, scale: 0.3 };
}

function buildSceneTransitions(scenes) {
  return scenes.map((scene, index) => createProductionSceneTransitionIntent({
    transitionId: `brush_hair_transition_scene_${scene.sceneIndex}_v1`,
    fromSceneId: scene.sceneId,
    toSceneId: scenes[index + 1]?.sceneId || null,
    intent: SCENE_MOTION[scene.sceneIndex].transition,
    durationMs: SCENE_TIMING[scene.sceneIndex].transitionDurationMs,
    continuityRequirements: ["SAME_YIMMA_IDENTITY", "SAME_LEARNER_IDENTITY", "SAME_BATHROOM_LAYOUT", "SAME_HAIRBRUSH_INSTANCE"],
    actionBridge: scene.sceneIndex === 3 ? "BRUSH_CONTACT_TOP_TO_DOWNWARD_STROKE" : scene.transitionOut,
    terminal: index === scenes.length - 1,
  }));
}

function characterMotionEntry(layer, previousState) {
  const state = layer.resolvedState;
  const transition = layer.incomingTransition;
  return {
    characterId: "yimma",
    startState: previousState ? { stateId: previousState.stateId, pose: previousState.selectedPose.semanticName, expression: previousState.selectedExpression.semanticName, actionPhase: previousState.actionPhase } : { stateId: state.stateId, pose: state.selectedPose.semanticName, expression: state.selectedExpression.semanticName, actionPhase: state.actionPhase },
    endState: { stateId: state.stateId, pose: state.selectedPose.semanticName, expression: state.selectedExpression.semanticName, actionPhase: state.actionPhase },
    motionIntent: transition?.motionIntent || "SUPPORTIVE_IDLE_HOLD",
    bodyMotion: transition?.bodyMotion || { poseChanged: false, from: state.selectedPose.semanticName, to: state.selectedPose.semanticName, actionPhaseChanged: false },
    headMotion: SCENE_MOTION[layer.sceneIndex].headMotion,
    attentionMotion: transition?.attentionMotion || { from: state.attentionTarget, to: state.attentionTarget },
    armMotion: SCENE_MOTION[layer.sceneIndex].armMotion,
    handMotion: SCENE_MOTION[layer.sceneIndex].handMotion,
    orientationChange: transition?.orientationChange || { from: state.orientation, to: state.orientation },
    positionChange: transition?.screenPositionChange || { from: state.screenPosition, to: state.screenPosition },
    scaleChange: { from: previousState?.scale || state.scale, to: state.scale },
    expressionTransition: { from: previousState?.selectedExpression?.semanticName || state.selectedExpression.semanticName, to: state.selectedExpression.semanticName },
    startHoldMs: SCENE_TIMING[layer.sceneIndex].introHoldMs,
    motionDurationMs: SCENE_TIMING[layer.sceneIndex].actionDurationMs,
    endHoldMs: SCENE_TIMING[layer.sceneIndex].reinforcementHoldMs,
    identityLock: { characterDefinitionVersion: state.characterDefinitionVersion, canonicalFingerprint: state.canonicalFingerprint, canonicalAssetId: state.canonicalIdentityEvidence.assetId },
    continuityId: state.continuityId,
    motionSynthesisRequired: layer.motionSynthesisRequired,
  };
}

function prepareBrushHairProductionMotion(options = {}) {
  const projectRoot = path.resolve(options.projectRoot || process.cwd());
  const lessonPackage = loadLatestProductionLessonPackage(projectRoot, options.packagePath);
  const characterPlan = JSON.parse(fs.readFileSync(path.resolve(projectRoot, options.characterPlanPath || DEFAULT_CHARACTER_PLAN_PATH), "utf8"));
  if (characterPlan.contractName !== "BrushHairYimmaCharacterPlan" || characterPlan.states.length !== 6) throw new Error("BRUSH_HAIR_CHARACTER_PLAN_INVALID");
  const registry = options.registryService || createStudioAssetRegistry({ projectRoot });
  const characterEngine = options.characterEngine || createYimmaCharacterEngine({ projectRoot, registryService: registry });
  const learnerIdentity = selectStudioAsset(registry, "learner", "generic_stylized_child", "generic_stylized_child_v1");
  const learnerStartPose = selectStudioAsset(registry, "learner_pose", "brush_hair_start", "generic_stylized_child_v1");
  const learnerDownwardPose = selectStudioAsset(registry, "learner_pose", "brush_hair_downward", "generic_stylized_child_v1");
  const hairbrush = selectStudioAsset(registry, "object", "hair_brush");
  const scenes = [...lessonPackage.sceneBlueprints].sort((a, b) => a.sceneIndex - b.sceneIndex);
  const sceneTransitions = buildSceneTransitions(scenes);
  const resolutions = [];
  let previousResolvedState = null;
  for (const scene of scenes) {
    const spec = characterStateSpecForScene(scene.sceneIndex);
    const requestedState = createYimmaCharacterState({ stateId: `brush_hair_yimma_${spec.key.toLowerCase()}`, continuityId: CONTINUITY_ID, ...spec });
    const resolution = resolveProductionYimmaCharacterLayer(characterEngine, requestedState, { sceneId: scene.sceneId, sceneIndex: scene.sceneIndex, previousResolvedState });
    if (!resolution.resolved) throw new Error(`BRUSH_HAIR_YIMMA_STATE_BLOCKED:${scene.sceneIndex}:${resolution.code}`);
    resolutions.push(resolution);
    previousResolvedState = resolution.state;
  }
  const characterPlanSceneMap = [0, 1, 2, 3, null, 5];
  characterPlanSceneMap.forEach((planIndex, sceneIndex) => {
    if (planIndex === null) return;
    const planned = characterPlan.states[planIndex];
    const resolved = resolutions[sceneIndex].state;
    if (planned.resolvedPose?.assetId !== resolved.selectedPose.assetId || planned.resolvedExpression?.assetId !== resolved.selectedExpression.assetId || planned.identityFingerprint !== resolved.canonicalFingerprint) {
      throw new Error(`BRUSH_HAIR_CHARACTER_PLAN_DRIFT:${sceneIndex + 1}`);
    }
  });

  const layers = resolutions.map((resolution, index) => bindProductionYimmaCharacterLayer(resolution.layer, {
    sceneId: scenes[index].sceneId,
    sceneIndex: scenes[index].sceneIndex,
    incomingTransition: resolution.transition,
    outgoingTransition: resolutions[index + 1]?.transition || null,
    motionSynthesisRequired: resolution.transition?.motionSynthesisRequired === true,
  }));
  const continuityScenes = scenes.map((scene, index) => ({
    sceneId: scene.sceneId,
    sceneIndex: scene.sceneIndex,
    yimmaCanonicalFingerprint: layers[index].canonicalFingerprint,
    yimmaContinuityId: layers[index].continuityId,
    learnerContinuityId: LEARNER_CONTINUITY_ID,
    learnerClothing: "yellow shirt, blue pants, blue-and-white shoes",
    learnerHair: "short dark brown hair",
    dominantHand: "RIGHT",
    environmentContinuityId: ENVIRONMENT_CONTINUITY_ID,
    bathroomLayout: scene.environment.templateId,
    hairbrushContinuityId: HAIRBRUSH_CONTINUITY_ID,
    hairbrushAssetId: hairbrush.assetId,
    cameraLanguage: "calm_medium_wide_child_safe",
    lightingIntent: "soft professional bathroom light",
    palette: ["soft pink", "light blue", "warm neutral"],
    objectState: SCENE_MOTION[scene.sceneIndex].brushEnd,
    characterPositions: { yimma: layers[index].normalizedPosition, learner: scene.characterBlocking.childPosition },
    actionEndState: SCENE_MOTION[scene.sceneIndex].learnerEnd,
  }));
  const videoContinuity = buildProductionLessonVideoContinuityState({ lessonProductionId: `lesson_production_${lessonPackage.lessonPackageId}`, learnerIdentityAssetId: learnerIdentity.assetId, environmentAssetSemantic: scenes[0].environment.templateId, scenes: continuityScenes });

  const blueprints = scenes.map((scene, index) => {
    const motion = SCENE_MOTION[scene.sceneIndex];
    const layer = layers[index];
    const learnerPose = scene.sceneIndex === 3 ? learnerStartPose : [4, 5].includes(scene.sceneIndex) ? learnerDownwardPose : null;
    return buildProductionSceneMotionBlueprint({
      lessonProductionId: videoContinuity.lessonProductionId,
      sceneId: scene.sceneId,
      sceneIndex: scene.sceneIndex,
      educationalGoal: scene.educationalObjective,
      durationIntent: { sourceEstimatedDurationSeconds: scene.estimatedDurationSeconds, teachingObservationPriority: [3, 4, 5].includes(scene.sceneIndex) ? "EXTENDED_ACTION_VISIBILITY" : "STANDARD_CLARITY" },
      characters: [
        characterMotionEntry(layer, resolutions[index - 1]?.state || null),
        { characterId: "learner", continuityId: LEARNER_CONTINUITY_ID, identityAssetId: learnerIdentity.assetId, poseAssetId: learnerPose?.assetId || null, startState: motion.learnerStart, endState: motion.learnerEnd, motionIntent: motion.learnerAction, dominantHand: "RIGHT", actorAttachment: motion.attachment, targetContact: motion.contact, contactMaintained: motion.maintained },
      ],
      objects: [{ objectInstanceId: "hairbrush", continuityId: HAIRBRUSH_CONTINUITY_ID, assetId: hairbrush.assetId, startPositionIntent: motion.brushStart, endPositionIntent: motion.brushEnd, orientation: "BRISTLES_TOWARD_HAIR", motionIntent: motion.learnerAction, actorAttachment: motion.attachment, targetContact: motion.contact, contactMaintained: motion.maintained, visibilityRequired: true }],
      camera: { intent: motion.camera, movementSource: scene.cameraPlan.movement, framing: scene.cameraPlan.framing, educationalFocus: [3, 4, 5].includes(scene.sceneIndex) ? "PRESERVE_ACTION_CONTACT_AREA" : scene.composition.primaryFocus, restrainedMotionRequired: true },
      teachingAction: { actionType: scene.teachingAction.actionType, description: scene.teachingAction.description, modeledSteps: [...scene.teachingAction.modeledSteps], learnerAction: scene.learnerAction.actionType },
      continuity: { input: index ? videoContinuity.scenes[index - 1] : null, output: videoContinuity.scenes[index], lockedIds: { yimma: CONTINUITY_ID, learner: LEARNER_CONTINUITY_ID, environment: ENVIRONMENT_CONTINUITY_ID, hairbrush: HAIRBRUSH_CONTINUITY_ID } },
      timing: clone(SCENE_TIMING[scene.sceneIndex]),
      narrationWindow: { narrationIntent: scene.spokenIntent, narrationStartMs: motion.narrationStartMs, narrationEndMs: motion.narrationEndMs, actionNarrationRelationship: motion.narrationRelationship },
      holds: { startHoldMs: SCENE_TIMING[scene.sceneIndex].introHoldMs, reinforcementHoldMs: SCENE_TIMING[scene.sceneIndex].reinforcementHoldMs },
      transitions: { incoming: index ? sceneTransitions[index - 1] : null, outgoing: sceneTransitions[index] },
      constraints: ["PRESERVE_CANONICAL_YIMMA_IDENTITY", "PRESERVE_LEARNER_IDENTITY", "PRESERVE_HAIRBRUSH_CONTINUITY", "NO_PROVIDER_PARAMETERS", "NO_MEDIA_EXECUTION"],
      qualityRequirements: { teachingActionReadable: true, contactAreaVisible: [3, 4, 5].includes(scene.sceneIndex), lowSensoryLoad: true, continuityValidated: true },
      approvedProductionFrame: null,
    });
  });

  const artifactBody = {
    contractName: "BrushHairProductionMotionBlueprint",
    schemaVersion: "1.0.0",
    sourceLessonPackage: { lessonPackageId: lessonPackage.lessonPackageId, contractType: lessonPackage.contractType, skillId: lessonPackage.skillId, sceneCount: lessonPackage.sceneCount },
    sourceCharacterPlan: { contractName: characterPlan.contractName, characterDefinitionVersion: characterPlan.characterDefinitionVersion, canonicalFingerprint: characterPlan.canonicalFingerprint, continuityId: characterPlan.continuityId, verifiedSceneMappings: [1, 2, 3, 4, 6] },
    resolvedAssets: { learnerIdentity, learnerStartPose, learnerDownwardPose, hairbrush },
    scenePreparations: scenes.map((scene, index) => ({ scene: { sceneId: scene.sceneId, sceneIndex: scene.sceneIndex, title: scene.title, purpose: scene.purpose, educationalObjective: scene.educationalObjective }, characterLayer: layers[index], motionBlueprint: blueprints[index] })),
    videoContinuity,
    motionBlueprintReadyScenes: blueprints.filter((item) => item.motionBlueprintReady).map((item) => item.sceneIndex),
    animationExecutionEligibleScenes: blueprints.filter((item) => item.animationExecutionEligible).map((item) => item.sceneIndex),
    motionSynthesisRequiredScenes: layers.filter((item) => item.motionSynthesisRequired).map((item) => item.sceneIndex),
    continuityValidation: {
      yimmaContinuityStable: layers.every((item) => item.continuityId === CONTINUITY_ID && item.canonicalFingerprint === layers[0].canonicalFingerprint),
      learnerContinuityStable: videoContinuity.scenes.every((item) => item.learnerContinuityId === LEARNER_CONTINUITY_ID),
      hairbrushContinuityStable: videoContinuity.scenes.every((item) => item.hairbrushContinuityId === HAIRBRUSH_CONTINUITY_ID && item.hairbrushAssetId === hairbrush.assetId),
      scene3ContactPreserved: blueprints[2].objects[0].targetContact === "LEARNER_HAIR_TOP" && blueprints[2].objects[0].contactMaintained === true,
      scene4DownwardMotionPreserved: blueprints[3].objects[0].startPositionIntent === "BRISTLES_CONTACT_TOP_OF_HAIR" && blueprints[3].objects[0].endPositionIntent === "BRISTLES_CONTACT_LOWER_HAIR" && blueprints[3].objects[0].contactMaintained === true,
      scene3To4ContinuousAction: blueprints[2].transitions.outgoing.intent === "CONTINUOUS_ACTION" && blueprints[3].transitions.incoming.intent === "CONTINUOUS_ACTION",
    },
    providerExecution: false,
    networkCalls: 0,
    imageGeneration: false,
    videoGeneration: false,
  };
  const artifactSha256 = crypto.createHash("sha256").update(stableStringify(artifactBody)).digest("hex");
  return { ...artifactBody, artifactSha256 };
}

function persistBrushHairProductionMotion(artifact, options = {}) {
  const projectRoot = path.resolve(options.projectRoot || process.cwd());
  const outputPath = path.resolve(projectRoot, options.outputPath || DEFAULT_OUTPUT_PATH);
  fs.mkdirSync(path.dirname(outputPath), { recursive: true });
  fs.writeFileSync(outputPath, `${JSON.stringify(artifact, null, 2)}\n`, "utf8");
  return { outputPath, relativePath: path.relative(projectRoot, outputPath).replace(/\\/g, "/") };
}

module.exports = { DEFAULT_PACKAGE_PATH, DEFAULT_CHARACTER_PLAN_PATH, DEFAULT_OUTPUT_PATH, LEARNER_CONTINUITY_ID, HAIRBRUSH_CONTINUITY_ID, ENVIRONMENT_CONTINUITY_ID, SCENE_TIMING, SCENE_MOTION, loadLatestProductionLessonPackage, selectStudioAsset, characterStateSpecForScene, prepareBrushHairProductionMotion, persistBrushHairProductionMotion };
