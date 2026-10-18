"use strict";

const { PHASE_MARKER } = require("./constants");

const REQUIRED_DELIVERABLES = Object.freeze({
  yimma: [
    "human-approved drawable torso/body layer", "human-approved head layer", "human-approved left/right arm layers", "human-approved left/right hand layers",
    "human-approved neck, shoulder, elbow, and wrist pivots", "human-approved pointing-hand reference/contact geometry", "human-approved tail layer and tail-base pivot",
    "identity-safe gill treatment for articulated head motion",
  ],
  helper: [
    "human approval of existing base/hand_back/hand_front candidate layers", "independent right upper-arm layer", "independent right forearm layer",
    "human-approved right shoulder, elbow, and wrist pivots", "resolved right_hand_grip_socket", "resolved front/left/right helper-hair contact points",
    "approved neutral/reach/lowered-arm states with canonical helper identity continuity",
  ],
  hairbrush: ["human-approved normalized grip anchor", "human-approved normalized bristle contact anchor", "human-approved orientation axis and default orientation", "motion-use approval record tied to object_hair_brush_v2 SHA"],
});

function actionStatus(motionPackage, semanticAction) {
  return motionPackage.supportedActions.find((item) => item.semanticAction === semanticAction) || null;
}

function evaluatePackageReadiness(name, motionPackage, requiredActions) {
  const actionResults = requiredActions.map((semanticAction) => {
    const capability = actionStatus(motionPackage, semanticAction);
    return { semanticAction, advertised: Boolean(capability), status: capability?.status || "UNSUPPORTED", blockingReasons: capability?.blockingReasons || [`UNSUPPORTED_ACTION:${semanticAction}`] };
  });
  const unresolvedGeometry = [...motionPackage.pivots, ...motionPackage.anchors, ...motionPackage.sockets, ...motionPackage.contactPoints].filter((item) => item.status === "UNRESOLVED").map((item) => item.pivotId || item.anchorId || item.socketId || item.contactPointId);
  const unapprovedLayers = motionPackage.layers.filter((layer) => layer.productionEligibility.motionApproved !== true).map((layer) => layer.layerId);
  const reasons = [];
  if (motionPackage.approval.state !== "APPROVED_FOR_MOTION") reasons.push(`PACKAGE_NOT_APPROVED_FOR_MOTION:${motionPackage.approval.state}`);
  if (motionPackage.layers.length === 0) reasons.push("NO_DRAWABLE_MOTION_LAYERS");
  if (unapprovedLayers.length) reasons.push(...unapprovedLayers.map((id) => `LAYER_NOT_MOTION_APPROVED:${id}`));
  if (unresolvedGeometry.length) reasons.push(...unresolvedGeometry.map((id) => `GEOMETRY_UNRESOLVED:${id}`));
  reasons.push(...actionResults.filter((item) => item.status !== "EXECUTABLE").map((item) => `ACTION_NOT_EXECUTABLE:${item.semanticAction}`));
  return { subject: name, motionReady: reasons.length === 0, approvalState: motionPackage.approval.state, packageId: motionPackage.packageId, existingCandidateLayers: motionPackage.layers.map((layer) => layer.layerId), unapprovedLayers, unresolvedGeometry, actionResults, requiredVisualDeliverables: [...REQUIRED_DELIVERABLES[name]], reasons };
}

function deriveBrushHairCapabilityGap(timeline, packages) {
  if (timeline?.contractName !== "LearningEpisodeTimeline" || timeline?.episode?.skillId !== "brush_hair") throw new Error("BRUSH_HAIR_TIMELINE_REQUIRED");
  const ownershipViolations = [];
  const sceneRequirements = timeline.scenes.map((scene) => {
    const brush = scene.props.find((prop) => prop.propId === "hairbrush");
    if (brush?.owner === "yimma" || brush?.usedBy === "yimma") ownershipViolations.push(`${scene.sceneId}:YIMMA_BRUSH_OWNERSHIP_FORBIDDEN`);
    if (brush?.target === "yimma" || brush?.contact?.target === "yimma") ownershipViolations.push(`${scene.sceneId}:YIMMA_HAIR_TARGET_FORBIDDEN`);
    if (scene.participants.length !== 2) ownershipViolations.push(`${scene.sceneId}:THIRD_PARTICIPANT_FORBIDDEN`);
    if (JSON.stringify(scene).toLowerCase().includes("practice_model")) ownershipViolations.push(`${scene.sceneId}:PRACTICE_MODEL_FORBIDDEN`);
    const requiredActions = scene.order === 1 ? { yimma: ["point"], helper: ["locate_object"], hairbrush: [] }
      : scene.order >= 2 && scene.order <= 4 ? { yimma: ["observe"], helper: ["grip", "move_to_hair", "establish_contact", "brush_downward"], hairbrush: ["attach_to_grip", "establish_hair_contact", "brush_downward"] }
        : { yimma: ["point"], helper: ["check_result"], hairbrush: [] };
    return { sceneId: scene.sceneId, order: scene.order, brushOwner: brush?.owner ?? null, brushTarget: brush?.target ?? null, hairRegion: brush?.contact?.region ?? null, requiredActions };
  });
  const yimmaActions = [...new Set(sceneRequirements.flatMap((scene) => scene.requiredActions.yimma))];
  const helperActions = [...new Set(sceneRequirements.flatMap((scene) => scene.requiredActions.helper))];
  const brushActions = [...new Set(sceneRequirements.flatMap((scene) => scene.requiredActions.hairbrush))];
  const subjects = {
    yimma: evaluatePackageReadiness("yimma", packages.yimma, yimmaActions),
    helper: evaluatePackageReadiness("helper", packages.helper, helperActions),
    hairbrush: evaluatePackageReadiness("hairbrush", packages.hairbrush, brushActions),
  };
  return {
    contractName: "BrushHairMotionCapabilityGapReport", schemaVersion: "1.0.0", phaseMarker: PHASE_MARKER,
    sourceTimelineId: timeline.timelineId, sceneRequirements, ownershipSafety: { valid: ownershipViolations.length === 0, violations: ownershipViolations, timelineRemainsAuthoritative: true },
    subjects, locallyExecutable: Object.values(subjects).every((item) => item.motionReady),
    result: Object.values(subjects).every((item) => item.motionReady) ? "READY" : "NOT_YET_LOCALLY_EXECUTABLE",
  };
}

module.exports = { REQUIRED_DELIVERABLES, evaluatePackageReadiness, deriveBrushHairCapabilityGap };
