"use strict";

const IMPLEMENTATION_VERSION = "phase_2_14_hair_practice_model_v1";
const DEMONSTRATION_TARGET = "hair_practice_model";
const REGIONS_BY_PURPOSE = Object.freeze({
  "brush front": "front",
  "brush left side": "left_side",
  "brush right side": "right_side",
});

function normalize(value) {
  return String(value || "").trim().toLowerCase().replace(/\s+/g, " ");
}

function resolveHairPracticeRegion(targetSkillId, purpose) {
  if (normalize(targetSkillId) !== "brush_hair") return null;
  return REGIONS_BY_PURPOSE[normalize(purpose)] || null;
}

function buildHairPracticeModelInstruction({ targetSkillId, purpose } = {}) {
  const demonstrationRegion = resolveHairPracticeRegion(targetSkillId, purpose);
  if (!demonstrationRegion) return null;

  return {
    implementationVersion: IMPLEMENTATION_VERSION,
    actionSemantic: "brush_hair",
    demonstrationTarget: DEMONSTRATION_TARGET,
    demonstrationRegion,
    instructionalProp: {
      conceptId: DEMONSTRATION_TARGET,
      role: "instructional_prop",
      identityBearing: false,
      referenceAssetRequired: false,
      studioAssetId: null,
      visualDescription: "simple neutral stylized hair-practice head with clearly brushable human-like hair",
      prohibitedInterpretations: [
        "person",
        "child",
        "learner",
        "character",
        "realistic_human_identity",
      ],
    },
    objectRelationships: {
      hairbrush: {
        owner: "yimma",
        usedBy: "yimma",
        target: DEMONSTRATION_TARGET,
      },
      yimma: {
        role: "instructor",
        controlsHairbrush: true,
        brushesSelf: false,
        brushesLearner: false,
      },
      learner: {
        role: "observer",
        holdsHairbrush: false,
        usesHairbrush: false,
        handsState: "empty_at_rest",
      },
    },
    activeInstructionalObjects: ["hairbrush", DEMONSTRATION_TARGET],
    attentionTarget: `${DEMONSTRATION_TARGET}_hair_${demonstrationRegion}`,
    compositionTarget: `brush_to_${DEMONSTRATION_TARGET}_hair_contact_${demonstrationRegion}`,
  };
}

module.exports = {
  IMPLEMENTATION_VERSION,
  DEMONSTRATION_TARGET,
  REGIONS_BY_PURPOSE,
  resolveHairPracticeRegion,
  buildHairPracticeModelInstruction,
};
