"use strict";

const CONTRACT_NAME = "LearningEpisodeTimeline";
const SCHEMA_VERSION = "1.0.0";
const PHASE_MARKER = "phase_2_17a_learning_episode_timeline_v1";
const EPISODE_MODES = Object.freeze(["guided_demonstration"]);
const NARRATION_MODES = Object.freeze(["spoken_instruction"]);
const INSTRUCTIONAL_ROLES = Object.freeze(["instructor", "demonstrator"]);
const TRANSITION_TYPES = Object.freeze(["cut", "soft_cut", "match_action", "continuous_action", "hold_and_cut"]);
const REPETITION_PASSES = Object.freeze(["demonstration", "reinforcement"]);
const SUPPORTED_NARRATION_SOURCES = Object.freeze(["brush_hair_teaching_purpose_v1", "brush_hair_yimma_led_episode_v1"]);
const YIMMA_IDENTITY = Object.freeze({ assetId: "canonical_yimma_canonical_identity_sheet_v1", sha256: "03844f1a1142ab0e3fc488728d9c03b879b4f88a705c80ea9eda6d2d335470c7" });
const HELPER_IDENTITY = Object.freeze({ assetId: "learner_generic_stylized_child_v1", sha256: "5a03a5666a333499ff9adb8d99ea0733356e3d824526030a7276bff62baa55cc" });

module.exports = { CONTRACT_NAME, SCHEMA_VERSION, PHASE_MARKER, EPISODE_MODES, NARRATION_MODES, INSTRUCTIONAL_ROLES, TRANSITION_TYPES, REPETITION_PASSES, SUPPORTED_NARRATION_SOURCES, YIMMA_IDENTITY, HELPER_IDENTITY };
