"use strict";

const { buildMotionAssetPackage } = require("./motionAssetPackage");
const { YIMMA_IDENTITY, HELPER_IDENTITY, HAIRBRUSH_AUTHORITY } = require("./constants");

const DEFAULT_TRANSFORM = Object.freeze({ translation: { x: 0, y: 0 }, rotationNormalized: 0, scale: { x: 1, y: 1 } });
const SENSORY = Object.freeze({ motionIntensity: "low", reducedMotionAlternative: "static_hold", rapidMotion: false, flashing: false, repetitionCount: 1 });
const requirement = (kind, id) => ({ kind, id });

function blockedAction(semanticAction, requirements, ontologyActionId = null) {
  return { semanticAction, ontologyActionId, status: "BLOCKED", requirements, sensory: { ...SENSORY }, blockingReasons: requirements.map((item) => `UNRESOLVED_${item.kind.toUpperCase()}:${item.id}`) };
}

function buildYimmaCandidatePackage() {
  const actions = {
    idle: [], orient: [requirement("joint", "neck")], point: [requirement("joint", "right_shoulder"), requirement("joint", "right_elbow"), requirement("pivot", "right_shoulder_pivot")],
    wave: [requirement("joint", "right_shoulder"), requirement("joint", "right_elbow"), requirement("joint", "right_wrist")], nod: [requirement("joint", "neck")],
    encourage: [requirement("joint", "right_shoulder")], observe: [requirement("joint", "neck")], celebrate: [requirement("joint", "left_shoulder"), requirement("joint", "right_shoulder")],
  };
  return buildMotionAssetPackage({
    packageKind: "CHARACTER", character: { characterId: "yimma", semanticRole: "instructor", motionAssetStatus: "CANDIDATE_REQUIREMENTS_ONLY" }, identityAuthority: YIMMA_IDENTITY,
    layers: [], joints: [],
    pivots: ["neck_pivot", "left_shoulder_pivot", "right_shoulder_pivot", "left_elbow_pivot", "right_elbow_pivot", "left_wrist_pivot", "right_wrist_pivot", "tail_base_pivot"].map((pivotId) => ({ pivotId, status: "UNRESOLVED", position: null, evidence: "NO_APPROVED_LAYER_GEOMETRY" })),
    anchors: [], sockets: [], contactPoints: [], supportedActions: Object.entries(actions).map(([action, requirements]) => blockedAction(action, requirements)),
    constraints: ["IDENTITY_AUTHORITY_IMMUTABLE", "INSTRUCTOR_ONLY_FOR_BRUSH_HAIR", "HAIRBRUSH_OWNERSHIP_FORBIDDEN", "NO_UNAPPROVED_DERIVED_VISUALS"],
    provenance: { authorship: "REPOSITORY_ASSET_AUDIT", sources: [{ assetId: YIMMA_IDENTITY.assetId, sha256: YIMMA_IDENTITY.sha256, use: "IDENTITY_AUTHORITY_ONLY_NOT_DRAWABLE_RIG_LAYER" }], visualDerivation: "NONE", unauthorizedExternalVisuals: false },
    approval: { state: "UNRESOLVED", humanApproved: false, approvedBy: null, approvedAt: null, notes: "No human-approved articulated YIMMA layers or geometry exist." },
  });
}

function helperLayer(layerId, semanticPart, assetId, sha256, drawOrder) {
  return { layerId, semanticPart, assetId, assetSha256: sha256, sourceIdentityAssetId: HELPER_IDENTITY.assetId, sourceIdentitySha256: HELPER_IDENTITY.sha256, drawOrder, bounds: { x: 0, y: 0, width: 1, height: 1 }, defaultTransform: { ...DEFAULT_TRANSFORM }, parentJoint: null, visibility: "VISIBLE", mirroringPolicy: "FORBIDDEN_WITHOUT_REVIEW", productionEligibility: { studioEligible: false, motionApproved: false, humanApprovalRecordId: null } };
}

function buildHelperCandidatePackage() {
  const shoulder = requirement("joint", "right_shoulder"); const elbow = requirement("joint", "right_elbow"); const wrist = requirement("joint", "right_wrist");
  const grip = requirement("socket", "right_hand_grip_socket");
  return buildMotionAssetPackage({
    packageKind: "CHARACTER", character: { characterId: "helper", semanticRole: "demonstrator", motionAssetStatus: "UNAPPROVED_LAYER_CANDIDATE" }, identityAuthority: HELPER_IDENTITY,
    layers: [
      helperLayer("helper_base", "character_base", "candidate_helper_grip_base_v1", "97b14eb5bd6a197d4e750a5c87f9a3d4e36309983b64f1adb58afff87fc57d70", 0),
      helperLayer("right_hand_back", "right_hand_back", "candidate_helper_right_hand_back_v1", "cfec3165256c42ac26855f3a0d095ae240802072ed088e9af28a7640cc2d9cad", 1),
      helperLayer("right_hand_front", "right_hand_front", "candidate_helper_right_hand_front_v1", "162924646c26ca2f4676f6ba684d38662dceb906aa20ee417a6d31eb5bf90398", 2),
    ],
    joints: [], pivots: ["right_shoulder_pivot", "right_elbow_pivot", "right_wrist_pivot", "neck_pivot"].map((pivotId) => ({ pivotId, status: "UNRESOLVED", position: null, evidence: "NO_HUMAN_APPROVED_PIVOT" })), anchors: [],
    sockets: [{ socketId: "right_hand_grip_socket", semanticPurpose: "ATTACH_EXTERNAL_PROP", ownerLayerId: "right_hand_back", anchorId: null, allowedPropIds: ["hairbrush"], status: "UNRESOLVED", evidence: "EMPTY_HANDLE_CHANNEL_EXISTS_BUT_SOCKET_GEOMETRY_NOT_HUMAN_APPROVED" }],
    contactPoints: ["front", "left_side", "right_side"].map((region) => ({ contactPointId: `helper_hair_${region}`, semanticRegion: region, ownerLayerId: "helper_base", position: null, status: "UNRESOLVED", evidence: "NO_HUMAN_APPROVED_HAIR_CONTACT_GEOMETRY" })),
    supportedActions: [
      blockedAction("locate_object", [requirement("joint", "neck")], "locate_primary_object"), blockedAction("reach", [shoulder, elbow]), blockedAction("pick_up", [shoulder, elbow, wrist, grip]), blockedAction("grip", [wrist, grip]),
      blockedAction("move_to_hair", [shoulder, elbow, wrist, grip, requirement("contactPoint", "helper_hair_front")]), blockedAction("establish_contact", [shoulder, elbow, wrist, grip, requirement("contactPoint", "helper_hair_front")], "establish_surface_contact"),
      blockedAction("brush_downward", [shoulder, elbow, wrist, grip, requirement("contactPoint", "helper_hair_front"), requirement("contactPoint", "helper_hair_left_side"), requirement("contactPoint", "helper_hair_right_side")], "brush_hair_downward_stroke"),
      blockedAction("release", [wrist, grip]), blockedAction("check_result", [requirement("joint", "neck")], "acknowledge_completion"),
    ],
    constraints: ["IDENTITY_AUTHORITY_IMMUTABLE", "HELPER_ONLY_BRUSH_OWNERSHIP", "TARGET_HELPER_HAIR_ONLY", "NO_PRACTICE_MODEL", "NO_THIRD_CHARACTER", "TIMELINE_OWNERSHIP_AUTHORITATIVE"],
    provenance: { authorship: "SOURCE_PIXEL_PARTITION_CANDIDATE", sources: [{ assetId: HELPER_IDENTITY.assetId, sha256: HELPER_IDENTITY.sha256, use: "IDENTITY_AUTHORITY" }, { assetId: "learner_pose_right_hand_grip_ready_near_head_v1", sha256: "08bf01a98e0f73fc5366d663f1b8674a57a383c8b489ae83e2a8e85f69335b87", use: "PARTITIONED_VISIBLE_PIXELS" }], visualDerivation: "PARTITION_EXISTING_SOURCE_PIXELS_ONLY", exactVisiblePixelRecomposition: true, unauthorizedExternalVisuals: false },
    approval: { state: "AWAITING_HUMAN_VISUAL_APPROVAL", humanApproved: false, approvedBy: null, approvedAt: null, notes: "Derived layer visuals and all geometry remain unapproved for motion." },
  });
}

function buildHairbrushCandidatePackage() {
  return buildMotionAssetPackage({
    packageKind: "PROP", character: { characterId: "hairbrush", semanticRole: "instructional_prop", motionAssetStatus: "APPROVED_STILL_UNRESOLVED_MOTION_GEOMETRY" }, identityAuthority: HAIRBRUSH_AUTHORITY,
    layers: [{ layerId: "hairbrush_visual", semanticPart: "whole_prop", assetId: HAIRBRUSH_AUTHORITY.assetId, assetSha256: HAIRBRUSH_AUTHORITY.sha256, sourceIdentityAssetId: HAIRBRUSH_AUTHORITY.assetId, sourceIdentitySha256: HAIRBRUSH_AUTHORITY.sha256, drawOrder: 0, bounds: { x: 0, y: 0, width: 1, height: 1 }, defaultTransform: { ...DEFAULT_TRANSFORM }, parentJoint: null, visibility: "VISIBLE", mirroringPolicy: "REQUIRES_ORIENTATION_VALIDATION", productionEligibility: { studioEligible: true, motionApproved: false, humanApprovalRecordId: null } }],
    joints: [], pivots: [],
    anchors: [{ anchorId: "hairbrush_grip_anchor", semanticPurpose: "GRIP", ownerLayerId: "hairbrush_visual", position: null, status: "UNRESOLVED" }, { anchorId: "hairbrush_bristle_contact_anchor", semanticPurpose: "SURFACE_CONTACT", ownerLayerId: "hairbrush_visual", position: null, status: "UNRESOLVED" }],
    sockets: [], contactPoints: [], supportedActions: [blockedAction("attach_to_grip", [requirement("anchor", "hairbrush_grip_anchor")]), blockedAction("establish_hair_contact", [requirement("anchor", "hairbrush_bristle_contact_anchor")], "establish_surface_contact"), blockedAction("brush_downward", [requirement("anchor", "hairbrush_grip_anchor"), requirement("anchor", "hairbrush_bristle_contact_anchor")], "brush_hair_downward_stroke")],
    constraints: ["NO_PHYSICS_INFERENCE", "TIMELINE_OWNER_REQUIRED", "ATTACH_ONLY_TO_HELPER_RIGHT_HAND_FOR_BRUSH_HAIR", "TARGET_HELPER_HAIR_ONLY"],
    provenance: { authorship: "STUDIO_ASSET_AUDIT", sources: [{ assetId: HAIRBRUSH_AUTHORITY.assetId, sha256: HAIRBRUSH_AUTHORITY.sha256, use: "APPROVED_PROP_VISUAL" }], visualDerivation: "NONE", unauthorizedExternalVisuals: false },
    approval: { state: "UNRESOLVED", humanApproved: false, approvedBy: null, approvedAt: null, notes: "Still asset is approved; grip/bristle anchors and orientation remain unapproved." },
  });
}

function buildCurrentMotionAssetCandidates() { return { yimma: buildYimmaCandidatePackage(), helper: buildHelperCandidatePackage(), hairbrush: buildHairbrushCandidatePackage() }; }

module.exports = { DEFAULT_TRANSFORM, SENSORY, buildYimmaCandidatePackage, buildHelperCandidatePackage, buildHairbrushCandidatePackage, buildCurrentMotionAssetCandidates };
