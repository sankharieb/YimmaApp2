"use strict";

const MOTION_ASSET_CONTRACT = "MotionAssetPackage";
const ACTION_CLIP_CONTRACT = "MotionActionClip";
const SCHEMA_VERSION = "1.0.0";
const PHASE_MARKER = "phase_2_17b_motion_asset_contract_v1";
const APPROVAL_STATES = Object.freeze(["UNRESOLVED", "TECHNICALLY_READY", "AWAITING_HUMAN_VISUAL_APPROVAL", "APPROVED_FOR_MOTION", "REJECTED"]);
const PACKAGE_KINDS = Object.freeze(["CHARACTER", "PROP"]);
const CAPABILITY_STATES = Object.freeze(["EXECUTABLE", "BLOCKED"]);
const RESOLUTION_STATES = Object.freeze(["RESOLVED", "UNRESOLVED"]);
const YIMMA_IDENTITY = Object.freeze({ kind: "CHARACTER_IDENTITY", assetId: "canonical_yimma_canonical_identity_sheet_v1", sha256: "03844f1a1142ab0e3fc488728d9c03b879b4f88a705c80ea9eda6d2d335470c7" });
const HELPER_IDENTITY = Object.freeze({ kind: "CHARACTER_IDENTITY", assetId: "learner_generic_stylized_child_v1", sha256: "5a03a5666a333499ff9adb8d99ea0733356e3d824526030a7276bff62baa55cc" });
const HAIRBRUSH_AUTHORITY = Object.freeze({ kind: "PROP_VISUAL_AUTHORITY", assetId: "object_hair_brush_v2", sha256: "d0743aac207f1535ed32f039e581a1c89583addfa2003bc19531752407b4d819" });
const COORDINATE_SPACE = Object.freeze({ system: "NORMALIZED_CARTESIAN_2D", origin: "TOP_LEFT", xAxis: "RIGHT", yAxis: "DOWN", bounds: { min: 0, max: 1 }, referenceDimensions: null, pivotSemantics: "NORMALIZED_WITHIN_PACKAGE_BOUNDS", anchorSemantics: "NORMALIZED_WITHIN_OWNER_LAYER_BOUNDS" });

module.exports = { MOTION_ASSET_CONTRACT, ACTION_CLIP_CONTRACT, SCHEMA_VERSION, PHASE_MARKER, APPROVAL_STATES, PACKAGE_KINDS, CAPABILITY_STATES, RESOLUTION_STATES, YIMMA_IDENTITY, HELPER_IDENTITY, HAIRBRUSH_AUTHORITY, COORDINATE_SPACE };
