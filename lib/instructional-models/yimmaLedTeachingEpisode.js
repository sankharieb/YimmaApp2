"use strict";

const CONTRACT_NAME = "YimmaLedTeachingEpisode";
const CONTRACT_VERSION = "1.0.0";
const IMPLEMENTATION_VERSION = "phase_2_18a_yimma_led_teaching_episode_v1";
const NARRATION_SOURCE = "brush_hair_yimma_led_episode_v1";
const NARRATION_VERSION = "1.0.0";

const BRUSH_HAIR_BEATS = Object.freeze([
  { beatId: "INTRODUCE", purpose: "Introduce the hairbrush", learningObjective: "Notice the hairbrush and bathroom context", actionSemantic: "introduce_hairbrush", poseSemantic: "point_right", expressionSemantic: "encouraging", cameraIntent: "medium_establishing", brushOwner: null, brushTarget: null, contactRequired: false, narration: "This is my hairbrush!" },
  { beatId: "PICK_UP", purpose: "Pick up the hairbrush", learningObjective: "See how to pick up and hold the hairbrush", actionSemantic: "pick_up_hairbrush", poseSemantic: "pick_up_object", expressionSemantic: "focused", cameraIntent: "medium_object_readable", brushOwner: "yimma", brushTarget: null, contactRequired: false, narration: "Let's pick it up." },
  { beatId: "PLACE", purpose: "Place the brush on the head", learningObjective: "See where the hairbrush starts", actionSemantic: "place_brush_on_head", poseSemantic: "brush_hair", expressionSemantic: "focused", cameraIntent: "close_action", brushOwner: "yimma", brushTarget: "yimma_head", contactRequired: true, narration: "Put the brush up here." },
  { beatId: "BRUSH", purpose: "Brush gently from top to down", learningObjective: "See one gentle top-to-down brushing action", actionSemantic: "brush_head_top_to_down", poseSemantic: "brush_hair", expressionSemantic: "encouraging", cameraIntent: "close_instructional", brushOwner: "yimma", brushTarget: "yimma_head", contactRequired: true, teachingMotion: "TOP_TO_DOWN", narration: "Brush down... nice and gentle." },
  { beatId: "CHECK", purpose: "Check the result in the mirror", learningObjective: "Look in the mirror after brushing", actionSemantic: "check_result_in_mirror", poseSemantic: "look_right", expressionSemantic: "calm", cameraIntent: "mirror_aware", brushOwner: null, brushTarget: null, contactRequired: false, mirrorAttentionRequired: true, narration: "Let's look in the mirror." },
  { beatId: "CELEBRATE", purpose: "Celebrate completion", learningObjective: "Recognize that the brushing routine is complete", actionSemantic: "celebrate_completion", poseSemantic: "celebrate", expressionSemantic: "celebrating", cameraIntent: "medium_celebratory", brushOwner: null, brushTarget: null, contactRequired: false, completionIntent: true, narration: "All done! Great job!" },
]);

function clone(value) { return JSON.parse(JSON.stringify(value)); }

function buildYimmaLedTeachingEpisode({ targetSkillId }) {
  if (targetSkillId !== "brush_hair") return null;
  return {
    contractName: CONTRACT_NAME,
    contractVersion: CONTRACT_VERSION,
    implementationVersion: IMPLEMENTATION_VERSION,
    targetSkillId,
    episodeModel: "yimma_led",
    primaryTeachingCharacter: "yimma",
    demonstrator: "yimma",
    narrator: "yimma",
    helperRequired: false,
    learnerOnScreenRequired: false,
    visualIdentityBindings: { yimma: "canonical_yimma" },
    narrationSource: NARRATION_SOURCE,
    narrationVersion: NARRATION_VERSION,
    beats: BRUSH_HAIR_BEATS.map((beat, index) => ({
      ...clone(beat),
      sceneId: `brush_hair_beat_${index + 1}_${beat.beatId.toLowerCase()}`,
      order: index + 1,
      actor: "yimma",
      brushUser: beat.brushOwner,
      narrator: "yimma",
    })),
  };
}

function validateYimmaLedTeachingEpisode(episode) {
  if (episode == null) return null;
  if (episode.contractName !== CONTRACT_NAME || episode.contractVersion !== CONTRACT_VERSION) throw new Error("episodeBeatPlan contract is invalid");
  if (episode.targetSkillId !== "brush_hair" || episode.implementationVersion !== IMPLEMENTATION_VERSION) throw new Error("episodeBeatPlan implementation is unsupported");
  if (episode.primaryTeachingCharacter !== "yimma" || episode.demonstrator !== "yimma" || episode.narrator !== "yimma") throw new Error("episodeBeatPlan must be YIMMA-led");
  if (episode.helperRequired !== false || episode.learnerOnScreenRequired !== false) throw new Error("episodeBeatPlan must not require helper or learner on screen");
  if (!Array.isArray(episode.beats) || episode.beats.length !== 6) throw new Error("brush_hair episodeBeatPlan must contain six beats");
  const ids = episode.beats.map((beat) => beat.beatId);
  if (ids.join(",") !== BRUSH_HAIR_BEATS.map((beat) => beat.beatId).join(",")) throw new Error("brush_hair episodeBeatPlan beat order is invalid");
  return clone(episode);
}

function buildYimmaLedInstructionalDemonstration(episode, beat) {
  const activeInstructionalObjects = ["hairbrush", ...(beat.mirrorAttentionRequired ? ["mirror"] : [])];
  return {
    implementationVersion: IMPLEMENTATION_VERSION,
    episodeModel: episode.episodeModel,
    beatId: beat.beatId,
    primaryTeachingCharacter: "yimma",
    demonstrator: "yimma",
    instructionalRoles: { yimma: "instructor" },
    visualIdentityBindings: { yimma: "canonical_yimma" },
    helperRequired: false,
    learnerOnScreenRequired: false,
    actionOwner: "yimma",
    actionSemantic: beat.actionSemantic,
    poseSemantic: beat.poseSemantic,
    expressionSemantic: beat.expressionSemantic,
    demonstrationTarget: beat.brushTarget || (beat.mirrorAttentionRequired ? "mirror" : "hairbrush"),
    demonstrationRegion: beat.brushTarget ? "yimma_head" : null,
    teachingMotion: beat.teachingMotion || null,
    cameraIntent: beat.cameraIntent,
    objectRelationships: {
      yimma: { role: "instructor_demonstrator", holdsHairbrush: beat.brushOwner === "yimma", usesHairbrush: beat.brushOwner === "yimma", brushesSelf: beat.brushTarget === "yimma_head" },
      hairbrush: { visible: true, active: beat.brushOwner === "yimma", owner: beat.brushOwner, usedBy: beat.brushUser, target: beat.brushTarget, contactRequired: beat.contactRequired === true },
      mirror: { attentionRequired: beat.mirrorAttentionRequired === true, actor: beat.mirrorAttentionRequired ? "yimma" : null },
    },
    activeInstructionalObjects,
    attentionTarget: beat.mirrorAttentionRequired ? "mirror" : (beat.brushTarget || "hairbrush"),
    compositionTarget: beat.mirrorAttentionRequired ? "mirror" : (beat.brushTarget || "hairbrush"),
    narration: { narrator: "yimma", text: beat.narration, language: "en", source: episode.narrationSource, version: episode.narrationVersion, delivery: { rate: 0.9, pitch: 1 } },
    completionIntent: beat.completionIntent === true,
  };
}

function getPresentationScenePlans(lessonBlueprint) {
  return lessonBlueprint?.episodeBeatPlan?.beats || lessonBlueprint.sceneRequirements;
}

module.exports = { CONTRACT_NAME, CONTRACT_VERSION, IMPLEMENTATION_VERSION, NARRATION_SOURCE, NARRATION_VERSION, BRUSH_HAIR_BEATS, buildYimmaLedTeachingEpisode, validateYimmaLedTeachingEpisode, buildYimmaLedInstructionalDemonstration, getPresentationScenePlans };
