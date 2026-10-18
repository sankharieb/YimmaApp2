"use strict";

const { CONTRACT_NAME, SCHEMA_VERSION, EPISODE_MODES, NARRATION_MODES, INSTRUCTIONAL_ROLES, TRANSITION_TYPES, REPETITION_PASSES, SUPPORTED_NARRATION_SOURCES } = require("./constants");
const { timelineFingerprint } = require("./canonicalSerialization");

const ERROR_CODES = Object.freeze({
  CONTRACT_INVALID: "TIMELINE_CONTRACT_INVALID", SCHEMA_VERSION_INVALID: "TIMELINE_SCHEMA_VERSION_INVALID",
  SOURCE_INVALID: "TIMELINE_SOURCE_INVALID", EPISODE_INVALID: "TIMELINE_EPISODE_INVALID",
  SCENES_REQUIRED: "TIMELINE_SCENES_REQUIRED", DUPLICATE_SCENE_ID: "TIMELINE_DUPLICATE_SCENE_ID",
  SCENE_ORDER_INVALID: "TIMELINE_SCENE_ORDER_INVALID", TIMING_INVALID: "TIMELINE_TIMING_INVALID",
  TIMING_OVERLAP: "TIMELINE_TIMING_OVERLAP", NARRATOR_REQUIRED: "TIMELINE_NARRATOR_REQUIRED",
  NARRATION_SOURCE_UNSUPPORTED: "TIMELINE_NARRATION_SOURCE_UNSUPPORTED", PARTICIPANT_IDENTITY_REQUIRED: "TIMELINE_PARTICIPANT_IDENTITY_REQUIRED",
  PARTICIPANT_REFERENCE_UNKNOWN: "TIMELINE_PARTICIPANT_REFERENCE_UNKNOWN", INSTRUCTIONAL_ROLE_INVALID: "TIMELINE_INSTRUCTIONAL_ROLE_INVALID", ACTION_ACTOR_ABSENT: "TIMELINE_ACTION_ACTOR_ABSENT",
  PROP_OWNER_ABSENT: "TIMELINE_PROP_OWNER_ABSENT", AUTOPLAY_LOOP_CONTRADICTION: "TIMELINE_AUTOPLAY_LOOP_CONTRADICTION",
  SENSORY_POLICY_INVALID: "TIMELINE_SENSORY_POLICY_INVALID", PROVIDER_CONTAMINATION: "TIMELINE_PROVIDER_CONTAMINATION",
  PRACTICE_MODEL_FORBIDDEN: "TIMELINE_PRACTICE_MODEL_FORBIDDEN", BRUSH_PARTICIPANTS_INVALID: "BRUSH_HAIR_PARTICIPANTS_INVALID",
  BRUSH_OWNER_INVALID: "BRUSH_HAIR_OWNER_INVALID", BRUSH_TARGET_INVALID: "BRUSH_HAIR_TARGET_INVALID",
  BRUSH_HELPER_ACTION_MISSING: "BRUSH_HAIR_HELPER_ACTION_MISSING", BRUSH_YIMMA_ACTION_FORBIDDEN: "BRUSH_HAIR_YIMMA_ACTION_FORBIDDEN",
  BRUSH_REQUIRED_SCENE_INVALID: "BRUSH_HAIR_REQUIRED_SCENE_INVALID", INTEGRITY_INVALID: "TIMELINE_INTEGRITY_INVALID",
});
const FORBIDDEN_KEYS = new Set(["provider", "providerid", "providerrequestid", "model", "modelid", "endpoint", "apikey", "authorization", "expo-speech", "reactnativecomponent", "image_generation", "videoproviderid"]);

function add(errors, code, path, message) { errors.push({ code, path, message }); }
function scanContamination(value, path, errors) {
  if (Array.isArray(value)) return value.forEach((item, index) => scanContamination(item, `${path}[${index}]`, errors));
  if (!value || typeof value !== "object") {
    if (typeof value === "string" && (/^[a-z]:\\/i.test(value) || value.includes("/v1/images/") || value.toLowerCase().includes("openai"))) add(errors, ERROR_CODES.PROVIDER_CONTAMINATION, path, "Provider or device-specific value is forbidden.");
    return;
  }
  for (const [key, item] of Object.entries(value)) {
    if (FORBIDDEN_KEYS.has(key.toLowerCase())) add(errors, ERROR_CODES.PROVIDER_CONTAMINATION, `${path}.${key}`, "Provider-specific field is forbidden.");
    scanContamination(item, `${path}.${key}`, errors);
  }
}

function validateBrushHair(timeline, errors) {
  if (timeline?.episode?.skillId !== "brush_hair" || !Array.isArray(timeline.scenes)) return;
  if (timeline.episode.actorModel === "yimma_led") {
    const expectedBeats = ["INTRODUCE", "PICK_UP", "PLACE", "BRUSH", "CHECK", "CELEBRATE"];
    if (timeline.scenes.length !== 6) add(errors, ERROR_CODES.BRUSH_REQUIRED_SCENE_INVALID, "scenes", "YIMMA-led brush_hair requires six presentation beats.");
    timeline.scenes.forEach((scene, index) => {
      if (scene.beatId !== expectedBeats[index]) add(errors, ERROR_CODES.BRUSH_REQUIRED_SCENE_INVALID, `scenes[${index}].beatId`, "YIMMA-led beat order is invalid.");
      const ids = (scene.participants || []).map((item) => item.participantId);
      if (ids.length !== 1 || ids[0] !== "yimma") add(errors, ERROR_CODES.BRUSH_PARTICIPANTS_INVALID, `scenes[${index}].participants`, "YIMMA must be the only participant.");
      if (scene.narration?.narratorIdentity !== "yimma") add(errors, ERROR_CODES.NARRATOR_REQUIRED, `scenes[${index}].narration`, "YIMMA must narrate every beat.");
      const brush = (scene.props || []).find((item) => item.propId === "hairbrush");
      if (["PICK_UP", "PLACE", "BRUSH"].includes(scene.beatId) && (!brush || brush.owner !== "yimma" || brush.usedBy !== "yimma")) add(errors, ERROR_CODES.BRUSH_OWNER_INVALID, `scenes[${index}].props`, "YIMMA must own and use the brush in PICK_UP, PLACE, and BRUSH.");
      if (["PLACE", "BRUSH"].includes(scene.beatId) && (brush?.target !== "yimma_head" || brush?.contact?.required !== true)) add(errors, ERROR_CODES.BRUSH_TARGET_INVALID, `scenes[${index}].props`, "PLACE and BRUSH must target YIMMA_HEAD with contact.");
      if (scene.beatId === "BRUSH" && !(scene.actions || []).some((action) => action.actor === "yimma" && action.constraints?.teachingMotion === "TOP_TO_DOWN")) add(errors, ERROR_CODES.BRUSH_REQUIRED_SCENE_INVALID, `scenes[${index}].actions`, "BRUSH must use TOP_TO_DOWN motion.");
      if (scene.beatId === "CHECK" && !(scene.props || []).some((item) => item.propId === "mirror" && item.present)) add(errors, ERROR_CODES.BRUSH_REQUIRED_SCENE_INVALID, `scenes[${index}].props`, "CHECK must include mirror attention.");
      if (scene.beatId === "CELEBRATE" && scene.completionBehavior !== "complete_episode") add(errors, ERROR_CODES.BRUSH_REQUIRED_SCENE_INVALID, `scenes[${index}].completionBehavior`, "CELEBRATE must complete the episode.");
    });
    return;
  }
  const expectedRegions = [null, "front", "left_side", "right_side", null];
  if (timeline.scenes.length !== 5) add(errors, ERROR_CODES.BRUSH_REQUIRED_SCENE_INVALID, "scenes", "brush_hair requires five scenes.");
  timeline.scenes.forEach((scene, index) => {
    const ids = (scene.participants || []).map((item) => item.participantId);
    if (ids.length !== 2 || !ids.includes("yimma") || !ids.includes("helper")) add(errors, ERROR_CODES.BRUSH_PARTICIPANTS_INVALID, `scenes[${index}].participants`, "Only YIMMA and helper are permitted.");
    const brush = (scene.props || []).find((item) => item.propId === "hairbrush");
    if ((scene.actions || []).some((action) => action.actor === "yimma" && String(action.semanticAction).includes("brush"))) add(errors, ERROR_CODES.BRUSH_YIMMA_ACTION_FORBIDDEN, `scenes[${index}].actions`, "YIMMA cannot brush.");
    if (index >= 1 && index <= 3) {
      if (!brush || brush.owner !== "helper" || brush.usedBy !== "helper") add(errors, ERROR_CODES.BRUSH_OWNER_INVALID, `scenes[${index}].props`, "Helper must own and use the brush.");
      if (brush?.target !== "helper_hair" || brush?.contact?.target !== "helper_hair" || brush?.contact?.required !== true) add(errors, ERROR_CODES.BRUSH_TARGET_INVALID, `scenes[${index}].props`, "Brush must contact helper hair.");
      const helperAction = (scene.actions || []).find((action) => action.actor === "helper" && action.target === "helper_hair");
      if (!helperAction || helperAction.constraints?.hairRegion !== expectedRegions[index]) add(errors, ERROR_CODES.BRUSH_HELPER_ACTION_MISSING, `scenes[${index}].actions`, "Required helper action is missing.");
    } else if (brush && (brush.owner === "yimma" || brush.usedBy === "yimma")) add(errors, ERROR_CODES.BRUSH_OWNER_INVALID, `scenes[${index}].props`, "YIMMA cannot own or use the brush.");
  });
}

function validateLearningEpisodeTimeline(timeline) {
  const errors = [];
  if (timeline?.contractName !== CONTRACT_NAME) add(errors, ERROR_CODES.CONTRACT_INVALID, "contractName", "Contract name is invalid.");
  if (timeline?.schemaVersion !== SCHEMA_VERSION) add(errors, ERROR_CODES.SCHEMA_VERSION_INVALID, "schemaVersion", "Schema version is invalid.");
  if (!timeline?.source?.skillId || !Array.isArray(timeline?.source?.sourceSceneIds)) add(errors, ERROR_CODES.SOURCE_INVALID, "source", "Source traceability is incomplete.");
  if (!EPISODE_MODES.includes(timeline?.episode?.episodeMode) || !NARRATION_MODES.includes(timeline?.episode?.narrationMode)) add(errors, ERROR_CODES.EPISODE_INVALID, "episode", "Episode mode is invalid.");
  if (timeline?.episode?.autoplay && timeline?.episode?.loop) add(errors, ERROR_CODES.AUTOPLAY_LOOP_CONTRADICTION, "episode.loop", "Autoplay cannot combine with infinite loop.");
  if (!Array.isArray(timeline?.scenes) || timeline.scenes.length === 0) add(errors, ERROR_CODES.SCENES_REQUIRED, "scenes", "Scenes are required.");
  else {
    const ids = new Set(); let priorEndMs = 0;
    timeline.scenes.forEach((scene, index) => {
      if (ids.has(scene.sceneId)) add(errors, ERROR_CODES.DUPLICATE_SCENE_ID, `scenes[${index}].sceneId`, "Scene IDs must be unique.");
      ids.add(scene.sceneId);
      if (scene.order !== index + 1) add(errors, ERROR_CODES.SCENE_ORDER_INVALID, `scenes[${index}].order`, "Scene order must be contiguous.");
      if (!Number.isInteger(scene.startMs) || !Number.isInteger(scene.durationMs) || scene.startMs < 0 || scene.durationMs <= 0) add(errors, ERROR_CODES.TIMING_INVALID, `scenes[${index}]`, "Scene timing is invalid.");
      if (scene.startMs < priorEndMs) add(errors, ERROR_CODES.TIMING_OVERLAP, `scenes[${index}].startMs`, "Scenes cannot overlap.");
      priorEndMs = scene.startMs + scene.durationMs;
      if (!scene.narration?.narratorIdentity) add(errors, ERROR_CODES.NARRATOR_REQUIRED, `scenes[${index}].narration`, "Narrator is required.");
      if (!SUPPORTED_NARRATION_SOURCES.includes(scene.narration?.source)) add(errors, ERROR_CODES.NARRATION_SOURCE_UNSUPPORTED, `scenes[${index}].narration.source`, "Narration source is unsupported.");
      const participants = new Set((scene.participants || []).map((item) => item.participantId));
      if (scene.narration?.narratorIdentity && !participants.has(scene.narration.narratorIdentity)) add(errors, ERROR_CODES.PARTICIPANT_REFERENCE_UNKNOWN, `scenes[${index}].narration.narratorIdentity`, "Narrator must reference a present participant.");
      for (const participant of scene.participants || []) {
        if (!participant.identityBinding?.assetId || !participant.identityBinding?.sha256) add(errors, ERROR_CODES.PARTICIPANT_IDENTITY_REQUIRED, `scenes[${index}].participants`, "Identity binding is required.");
        if (!INSTRUCTIONAL_ROLES.includes(participant.instructionalRole)) add(errors, ERROR_CODES.INSTRUCTIONAL_ROLE_INVALID, `scenes[${index}].participants`, "Instructional role is invalid.");
      }
      for (const action of scene.actions || []) {
        if (!participants.has(action.actor)) add(errors, ERROR_CODES.ACTION_ACTOR_ABSENT, `scenes[${index}].actions`, "Action actor must be present.");
        if (!Number.isInteger(action.startMs) || !Number.isInteger(action.durationMs) || action.startMs < 0 || action.durationMs <= 0 || action.startMs + action.durationMs > scene.durationMs) add(errors, ERROR_CODES.TIMING_INVALID, `scenes[${index}].actions`, "Action timing must fit inside its scene.");
      }
      for (const prop of scene.props || []) {
        if (prop.owner !== null && !participants.has(prop.owner)) add(errors, ERROR_CODES.PROP_OWNER_ABSENT, `scenes[${index}].props`, "Prop owner must be present.");
        if (prop.usedBy !== null && prop.usedBy !== undefined && !participants.has(prop.usedBy)) add(errors, ERROR_CODES.PARTICIPANT_REFERENCE_UNKNOWN, `scenes[${index}].props`, "Prop user must be present.");
      }
      if (!TRANSITION_TYPES.includes(scene.transition?.type) || !Number.isInteger(scene.transition?.durationMs) || scene.transition.durationMs < 0 || scene.transition.durationMs > scene.durationMs) add(errors, ERROR_CODES.TIMING_INVALID, `scenes[${index}].transition`, "Transition is invalid.");
      if (!Number.isInteger(scene.narration?.startOffsetMs) || scene.narration.startOffsetMs < 0 || scene.narration.startOffsetMs >= scene.durationMs) add(errors, ERROR_CODES.TIMING_INVALID, `scenes[${index}].narration.startOffsetMs`, "Narration start must fit inside its scene.");
      if (!REPETITION_PASSES.includes(scene.repetition?.pass) || !Number.isInteger(scene.repetition?.repeatCount) || scene.repetition.repeatCount < 0) add(errors, ERROR_CODES.TIMING_INVALID, `scenes[${index}].repetition`, "Repetition is invalid.");
    });
  }
  const sensory = timeline?.sensoryPolicy;
  if (!sensory || sensory.flashingAllowed !== false || sensory.suddenLoudEffectsAllowed !== false || sensory.narrationPriority !== true || !Number.isInteger(sensory.maxSimultaneousMovingParticipants) || sensory.maxSimultaneousMovingParticipants < 1) add(errors, ERROR_CODES.SENSORY_POLICY_INVALID, "sensoryPolicy", "Sensory policy is invalid.");
  if (JSON.stringify(timeline || {}).toLowerCase().includes("practice_model")) add(errors, ERROR_CODES.PRACTICE_MODEL_FORBIDDEN, "timeline", "Practice models are forbidden.");
  scanContamination(timeline, "timeline", errors);
  validateBrushHair(timeline, errors);
  const expectedFingerprint = timeline && typeof timeline === "object" ? timelineFingerprint(timeline) : null;
  if (!timeline?.timelineId || timeline?.integrity?.algorithm !== "sha256" || timeline?.integrity?.semanticFingerprint !== expectedFingerprint || timeline.timelineId !== `learning_episode_${expectedFingerprint}`) add(errors, ERROR_CODES.INTEGRITY_INVALID, "integrity", "Integrity metadata is invalid.");
  return { valid: errors.length === 0, errors };
}

function assertValidLearningEpisodeTimeline(timeline) {
  const result = validateLearningEpisodeTimeline(timeline);
  if (!result.valid) { const error = new Error(result.errors.map((item) => item.code).join(", ")); error.code = "LEARNING_EPISODE_TIMELINE_INVALID"; error.errors = result.errors; throw error; }
  return timeline;
}

module.exports = { ERROR_CODES, validateLearningEpisodeTimeline, assertValidLearningEpisodeTimeline };
