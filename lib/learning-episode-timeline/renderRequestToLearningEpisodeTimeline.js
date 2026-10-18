"use strict";

const { CONTRACT_NAME, SCHEMA_VERSION, PHASE_MARKER, YIMMA_IDENTITY, HELPER_IDENTITY } = require("./constants");
const { sha256, timelineFingerprint } = require("./canonicalSerialization");
const { assertValidLearningEpisodeTimeline } = require("./learningEpisodeTimelineValidator");

function clone(value) { return JSON.parse(JSON.stringify(value)); }
function normalizeTransition(value, terminal) {
  if (terminal) return "hold_and_cut";
  const text = String(value || "").toLowerCase();
  if (text.includes("continuous")) return "continuous_action";
  if (text.includes("match")) return "match_action";
  if (text.includes("soft")) return "soft_cut";
  return "cut";
}

function timingFor(performanceBlueprint, sceneId) {
  const scene = performanceBlueprint.scenePerformances.find((item) => item.sceneId === sceneId);
  const plan = performanceBlueprint.timingPlan?.perSceneTiming?.find((item) => item.sceneId === sceneId);
  const durationSeconds = Number(plan?.estimatedDurationSeconds ?? scene?.timing?.estimatedDuration);
  const transitionSeconds = Number(plan?.transitionDelaySeconds ?? scene?.timing?.transitionTiming ?? 0);
  if (!Number.isFinite(durationSeconds) || durationSeconds <= 0 || !Number.isFinite(transitionSeconds) || transitionSeconds < 0) throw new Error(`TIMELINE_SOURCE_TIMING_INVALID:${sceneId}`);
  return { durationMs: Math.round(durationSeconds * 1000), transitionDurationMs: Math.round(transitionSeconds * 1000), repeatLimit: Number(plan?.repeatLimit ?? scene?.timing?.repeatLimit ?? 1) };
}

function buildParticipants(sceneRequest, demonstration, identities) {
  const yimmaAction = sceneRequest.teachingIntent?.yimmaAction || sceneRequest.actionSemantic;
  const helperAction = demonstration.objectRelationships?.helper?.action;
  return [
    { participantId: "yimma", semanticRole: "yimma", instructionalRole: "instructor", sceneRole: "instructor", identityBinding: clone(identities.yimma), present: true, gazeTarget: sceneRequest.direction?.attention?.target || null, expression: sceneRequest.expressionSemantic || null, actionReferences: [`${sceneRequest.sceneId}:yimma:${yimmaAction}`] },
    { participantId: "helper", semanticRole: "helper", instructionalRole: "demonstrator", sceneRole: demonstration.objectRelationships?.hairbrush?.active ? "demonstrator" : demonstration.demonstrationTarget === "hairbrush" ? "viewer" : "demonstrator", identityBinding: clone(identities.helper), present: true, gazeTarget: demonstration.attentionTarget || null, expression: null, actionReferences: [`${sceneRequest.sceneId}:helper:${helperAction}`] },
  ];
}

function buildActions(sceneRequest, demonstration, durationMs, transitionDurationMs) {
  const actionStartMs = Math.min(1000, Math.floor(durationMs / 5));
  const actionDurationMs = Math.max(1, durationMs - actionStartMs - transitionDurationMs);
  const brush = demonstration.objectRelationships.hairbrush;
  const helper = demonstration.objectRelationships.helper;
  const helperTarget = demonstration.demonstrationTarget;
  return [
    { actionId: `${sceneRequest.sceneId}:yimma:${sceneRequest.teachingIntent?.yimmaAction || sceneRequest.actionSemantic}`, actor: "yimma", semanticAction: sceneRequest.teachingIntent?.yimmaAction || sceneRequest.actionSemantic, target: demonstration.attentionTarget || helperTarget, startMs: actionStartMs, durationMs: actionDurationMs, phase: "instruction", repetitionPass: 1, constraints: { physicalDemonstrator: false, ownsHairbrush: false, usesHairbrush: false } },
    { actionId: `${sceneRequest.sceneId}:helper:${helper.action}`, actor: "helper", semanticAction: helper.action, ontologyActionId: brush.active ? "brush_hair_downward_stroke" : demonstration.demonstrationTarget === "hairbrush" ? "locate_primary_object" : "acknowledge_completion", target: helperTarget, startMs: actionStartMs, durationMs: actionDurationMs, phase: "demonstration", repetitionPass: 1, constraints: { hairRegion: demonstration.demonstrationRegion, contactRequired: brush.active === true, ownsHairbrush: brush.owner === "helper", usesHairbrush: brush.usedBy === "helper" } },
  ];
}

function buildProps(demonstration) {
  const brush = demonstration.objectRelationships.hairbrush;
  const props = [{ propId: "hairbrush", present: demonstration.activeInstructionalObjects.includes("hairbrush"), owner: brush.owner, usedBy: brush.usedBy, active: brush.active, target: brush.target, contact: { required: brush.active === true, target: brush.target, region: demonstration.demonstrationRegion, semantics: brush.active ? "surface_contact" : "none" }, grip: brush.active ? { required: true, hand: "unspecified" } : null }];
  if (demonstration.activeInstructionalObjects.includes("mirror")) props.push({ propId: "mirror", present: true, owner: null, usedBy: "helper", active: true, target: "helper_hair_result", contact: { required: false, target: null, region: null, semantics: "none" }, grip: null });
  return props;
}

function buildScene(sceneRequest, performanceBlueprint, startMs, index, count, identities) {
  const demonstration = sceneRequest.instructionalDemonstration;
  if (!demonstration) throw new Error(`TIMELINE_INSTRUCTIONAL_DEMONSTRATION_REQUIRED:${sceneRequest.sceneId}`);
  const timing = timingFor(performanceBlueprint, sceneRequest.sceneId);
  const narration = demonstration.narration;
  return {
    sceneId: sceneRequest.sceneId, order: index + 1, startMs, durationMs: timing.durationMs, plannedDurationMs: timing.durationMs,
    purpose: sceneRequest.teachingIntent?.purpose || sceneRequest.renderGoal,
    narration: { narratorIdentity: narration.narrator, text: narration.text, language: narration.language, source: narration.source, deliveryIntent: clone(narration.delivery), startOffsetMs: 0, expectedCompletionBehavior: "wait_for_completion", durationBasis: "planned_not_observed" },
    participants: buildParticipants(sceneRequest, demonstration, identities), actions: buildActions(sceneRequest, demonstration, timing.durationMs, index === count - 1 ? 0 : timing.transitionDurationMs), props: buildProps(demonstration),
    camera: { framing: sceneRequest.direction?.camera?.framing || null, shotSize: sceneRequest.direction?.camera?.shotSize || null, angle: sceneRequest.direction?.camera?.angle || null, focusTarget: sceneRequest.direction?.attention?.target || null, movementIntent: sceneRequest.direction?.camera?.movement || "static", intensity: sceneRequest.direction?.pacing?.motionIntensity || "low", startMs: 0, endMs: timing.durationMs },
    transition: { type: normalizeTransition(null, index === count - 1), durationMs: index === count - 1 ? 0 : timing.transitionDurationMs, sensoryIntensity: sceneRequest.direction?.sensorySafety?.motionDensity || "low" },
    repetition: { pass: "demonstration", repeatCount: 0, finite: true, optionalReinforcementAllowed: timing.repeatLimit > 1, sourceRepeatLimit: timing.repeatLimit, slowerReplayIntent: null },
    sensory: { motionIntensity: sceneRequest.direction?.pacing?.motionIntensity || "low", simultaneousStimuliLimit: sceneRequest.direction?.sensorySafety?.simultaneousStimuliLimit || 2, backgroundComplexity: sceneRequest.direction?.sensorySafety?.backgroundComplexity || "low", cameraMotionLimit: sceneRequest.direction?.sensorySafety?.cameraMotionLimit || "static_or_gentle_only" },
    audioCues: { music: null, soundEffects: [], introCue: null, outroCue: null, ducking: null },
  };
}

function createLearningEpisodeTimeline({ renderRequest, performanceBlueprint, missionId = null, identityBindings = null }) {
  if (renderRequest?.contractName !== "RenderRequest") throw new Error("TIMELINE_RENDER_REQUEST_REQUIRED");
  if (performanceBlueprint?.contractName !== "PerformanceBlueprint") throw new Error("TIMELINE_PERFORMANCE_BLUEPRINT_REQUIRED");
  if (renderRequest.childId !== performanceBlueprint.childId || renderRequest.lessonId !== performanceBlueprint.performanceBlueprintId) throw new Error("TIMELINE_SOURCE_CONTRACT_MISMATCH");
  const requests = [...renderRequest.sceneRequests].sort((a, b) => a.order - b.order);
  const identities = identityBindings || { yimma: YIMMA_IDENTITY, helper: HELPER_IDENTITY };
  let startMs = 0;
  const scenes = requests.map((request, index) => { const scene = buildScene(request, performanceBlueprint, startMs, index, requests.length, identities); startMs += scene.durationMs; return scene; });
  const sourceSemanticFingerprint = sha256({ renderRequest: { lessonId: renderRequest.lessonId, targetSkillId: renderRequest.targetSkillId, sceneRequests: requests }, performanceBlueprint: { performanceBlueprintId: performanceBlueprint.performanceBlueprintId, sceneOrder: performanceBlueprint.sceneOrder, timingPlan: performanceBlueprint.timingPlan } });
  const body = {
    contractName: CONTRACT_NAME, schemaVersion: SCHEMA_VERSION, phaseMarker: PHASE_MARKER,
    source: { missionId, childId: renderRequest.childId || null, skillId: renderRequest.targetSkillId, sourcePhase: PHASE_MARKER, sourceContractVersions: { renderRequest: renderRequest.contractVersion, performanceBlueprint: performanceBlueprint.contractVersion }, sourceIds: { renderRequestId: renderRequest.renderRequestId, performanceBlueprintId: performanceBlueprint.performanceBlueprintId }, sourceSceneIds: requests.map((item) => item.sceneId), narrationSource: scenes[0]?.narration.source || null, instructionalModelMarker: requests[0]?.instructionalDemonstration?.implementationVersion || null, semanticFingerprint: sourceSemanticFingerprint },
    episode: { skillId: renderRequest.targetSkillId, sceneCount: scenes.length, estimatedDurationMs: startMs, autoplay: true, loop: false, narrationMode: "spoken_instruction", episodeMode: "guided_demonstration" }, scenes,
    sensoryPolicy: { reducedMotionCompatible: true, flashingAllowed: false, maxMotionIntensity: "low", maxSimultaneousMovingParticipants: 2, suddenLoudEffectsAllowed: false, narrationPriority: true, minimumSceneHoldMs: Math.min(...scenes.map((scene) => scene.durationMs)) },
    completion: { behavior: "complete_episode", autoLoop: false, celebrationIntent: "calm_acknowledgement", replayAllowed: true },
    audio: { backgroundMusic: null, soundEffects: [], introCue: null, outroCue: null, ducking: null },
  };
  const fingerprint = timelineFingerprint(body);
  return assertValidLearningEpisodeTimeline({ ...body, timelineId: `learning_episode_${fingerprint}`, integrity: { algorithm: "sha256", canonicalization: "stable_json_v1", semanticFingerprint: fingerprint } });
}

module.exports = { createLearningEpisodeTimeline };
