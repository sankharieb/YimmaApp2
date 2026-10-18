"use strict";

const { deepFreeze } = require("../contracts");
const { CURRENT_BRUSH_HAIR_EPISODE } = require("../product-evaluation/brushHairGoldStandard");

const BEAT_MAP = Object.freeze({
  INTRODUCE: { supportsNodeIds: ["brush_hair.recognize_hairbrush", "brush_hair.understand_hairbrush_purpose"], semanticRole: "MODELING_EXPOSURE", interactionPattern: "OBSERVE_MODEL" },
  PICK_UP: { supportsNodeIds: ["brush_hair.position_brush_on_hair"], semanticRole: "MODELING_EXPOSURE", interactionPattern: "OBSERVE_MODEL" },
  PLACE: { supportsNodeIds: ["brush_hair.identify_hair_target", "brush_hair.position_brush_on_hair"], semanticRole: "MODELING_EXPOSURE", interactionPattern: "OBSERVE_MODEL" },
  BRUSH: { supportsNodeIds: ["brush_hair.perform_brushing_action"], semanticRole: "MODELING_EXPOSURE", interactionPattern: "OBSERVE_MODEL" },
  CHECK: { supportsNodeIds: ["brush_hair.complete_brushing_sequence"], semanticRole: "MODELED_OUTCOME_EXPOSURE", interactionPattern: "OBSERVE_MODEL" },
  CELEBRATE: { supportsNodeIds: [], semanticRole: "EPISODE_CLOSURE", interactionPattern: "OBSERVE_MODEL" },
});
function mapCurrentBrushHairEpisodeToInteractionSemantics() {
  return deepFreeze({ mappingId: "current_brush_hair_episode_interaction_semantics_v1", sourceArtifactType: CURRENT_BRUSH_HAIR_EPISODE.artifactType, beats: CURRENT_BRUSH_HAIR_EPISODE.beats.map((beat) => ({ ...beat, ...BEAT_MAP[beat.beat], evidenceCreated: ["NON_PERFORMANCE_EXPOSURE"], evidenceNotCreated: ["LEARNER_RESPONSE", "LEARNER_PERFORMANCE", "INDEPENDENCE", "GENERALIZATION", "RETENTION", "MASTERY"] })), overallConclusion: "The six beats are reusable modeling assets inside a future learning loop, but are not a complete active learning interaction.", learnerPerformanceEstablished: false, assetsReusable: true, productionChanged: false });
}

module.exports = { mapCurrentBrushHairEpisodeToInteractionSemantics };
