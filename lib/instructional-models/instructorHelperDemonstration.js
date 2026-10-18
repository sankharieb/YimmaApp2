"use strict";

const IMPLEMENTATION_VERSION = "phase_2_15_yimma_instructor_helper_v1";

const SCENE_CONTRACTS = Object.freeze({
  "find hairbrush": Object.freeze({
    actionOwner: "yimma",
    demonstrationTarget: "hairbrush",
    hairRegion: null,
    narrationText: "First, find your hairbrush.",
    activeInstructionalObjects: ["hairbrush"],
    attentionTarget: "hairbrush",
    compositionTarget: "hairbrush_identification",
    helperAction: "finds_and_looks_toward_hairbrush",
    brushActive: false,
  }),
  "brush front": Object.freeze({
    actionOwner: "helper",
    demonstrationTarget: "helper_hair",
    hairRegion: "front",
    narrationText: "Brush the front of your hair.",
    activeInstructionalObjects: ["hairbrush", "helper_hair"],
    attentionTarget: "helper_hair_front",
    compositionTarget: "brush_to_helper_hair_contact_front",
    helperAction: "brushes_own_hair",
    brushActive: true,
  }),
  "brush left side": Object.freeze({
    actionOwner: "helper",
    demonstrationTarget: "helper_hair",
    hairRegion: "left_side",
    narrationText: "Now brush one side.",
    activeInstructionalObjects: ["hairbrush", "helper_hair"],
    attentionTarget: "helper_hair_left_side",
    compositionTarget: "brush_to_helper_hair_contact_left_side",
    helperAction: "brushes_own_hair",
    brushActive: true,
  }),
  "brush right side": Object.freeze({
    actionOwner: "helper",
    demonstrationTarget: "helper_hair",
    hairRegion: "right_side",
    narrationText: "Brush the other side.",
    activeInstructionalObjects: ["hairbrush", "helper_hair"],
    attentionTarget: "helper_hair_right_side",
    compositionTarget: "brush_to_helper_hair_contact_right_side",
    helperAction: "brushes_own_hair",
    brushActive: true,
  }),
  "check mirror": Object.freeze({
    actionOwner: "yimma",
    demonstrationTarget: "mirror",
    hairRegion: null,
    narrationText: "Check your hair in the mirror.",
    activeInstructionalObjects: ["mirror"],
    attentionTarget: "mirror_result",
    compositionTarget: "helper_hair_result_in_mirror",
    helperAction: "checks_own_hair_in_mirror",
    brushActive: false,
  }),
});

function normalize(value) {
  return String(value || "").trim().toLowerCase().replace(/\s+/g, " ");
}

function buildInstructorHelperDemonstration({ targetSkillId, purpose } = {}) {
  if (normalize(targetSkillId) !== "brush_hair") return null;
  const scene = SCENE_CONTRACTS[normalize(purpose)];
  if (!scene) return null;

  const helperUsesBrush = scene.brushActive === true;
  return {
    implementationVersion: IMPLEMENTATION_VERSION,
    visualIdentityBindings: {
      yimma: "yimma",
      helper: "learner",
    },
    instructionalRoles: {
      yimma: "instructor",
      helper: "demonstrator",
    },
    actionOwner: scene.actionOwner,
    demonstrationTarget: scene.demonstrationTarget,
    demonstrationRegion: scene.hairRegion,
    objectRelationships: {
      hairbrush: {
        active: scene.brushActive,
        owner: helperUsesBrush ? "helper" : null,
        usedBy: helperUsesBrush ? "helper" : null,
        target: helperUsesBrush ? "helper_hair" : null,
      },
      yimma: {
        role: "instructor",
        holdsHairbrush: false,
        usesHairbrush: false,
        brushesSelf: false,
        brushesHelper: false,
      },
      helper: {
        role: "demonstrator",
        identityBinding: "learner",
        action: scene.helperAction,
        holdsHairbrush: helperUsesBrush,
        usesHairbrush: helperUsesBrush,
        brushesOwnHair: helperUsesBrush,
        hairRegion: scene.hairRegion,
      },
    },
    narration: {
      narrator: "yimma",
      text: scene.narrationText,
      language: "en-US",
      source: "brush_hair_teaching_purpose_v1",
      delivery: {
        rate: 0.88,
        pitch: 1.0,
      },
    },
    activeInstructionalObjects: [...scene.activeInstructionalObjects],
    attentionTarget: scene.attentionTarget,
    compositionTarget: scene.compositionTarget,
  };
}

module.exports = {
  IMPLEMENTATION_VERSION,
  SCENE_CONTRACTS,
  buildInstructorHelperDemonstration,
};
