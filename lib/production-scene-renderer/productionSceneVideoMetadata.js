"use strict";

const crypto = require("crypto");
const { stableStringify } = require("./productionSceneReferenceResolver");

const MOTION_INTENTS = Object.freeze([
  "STATIC_ORIENTATION", "POINT", "LIFT_OBJECT", "CONTACT_OBJECT", "DOWNWARD_STROKE", "PRACTICE_ACTION", "CELEBRATE",
]);

function inferMotionIntent(request) {
  if (request.sceneIndex === 3 && request.teachingAction.actionSemantic === "brush_hair") return "CONTACT_OBJECT";
  if (request.sceneIndex === 4 && request.teachingAction.actionSemantic === "brush_hair") return "DOWNWARD_STROKE";
  if (request.sceneIndex === 5) return "PRACTICE_ACTION";
  if (request.sceneIndex === 6) return "CELEBRATE";
  if (request.teachingAction.phase === "IDENTIFY") return "POINT";
  return "STATIC_ORIENTATION";
}

function buildProductionSceneVideoMetadata(request, referencePackage) {
  const motionIntent = inferMotionIntent(request);
  const continuityPayload = {
    sceneId: request.sceneId,
    sceneIndex: request.sceneIndex,
    continuityStateId: request.continuity.continuityStateId,
    yimmaContinuityId: request.continuity.yimma.continuityId,
    learnerContinuityId: request.continuity.learner.continuityId,
    environmentContinuityId: request.continuity.environment.continuityId,
    objectContinuityIds: request.continuity.objects.map((entry) => entry.continuityId),
    referencePackageSha256: referencePackage.packageSha256,
    actionStartState: request.teachingAction.startState,
    actionEndState: request.teachingAction.endState,
  };
  const continuityFingerprint = crypto.createHash("sha256").update(stableStringify(continuityPayload)).digest("hex");
  const recommendedClipDurationMs = motionIntent === "DOWNWARD_STROKE" ? 4200 : motionIntent === "CONTACT_OBJECT" ? 3200 : 3000;
  return {
    sceneId: request.sceneId,
    sceneIndex: request.sceneIndex,
    continuityFingerprint,
    characters: {
      yimmaContinuityId: request.continuity.yimma.continuityId,
      learnerContinuityId: request.continuity.learner.continuityId,
    },
    environmentContinuityId: request.continuity.environment.continuityId,
    objectContinuityIds: request.continuity.objects.map((entry) => entry.continuityId),
    cameraState: {
      framing: request.scene.cameraFraming,
      angle: request.scene.cameraAngle,
      visualFocusRegion: request.renderHints.visualFocusRegion,
    },
    subjectPositions: {
      learner: request.objects[0]?.relativePlacementIntent || request.educationalIntent.learnerAction,
      yimma: request.educationalIntent.yimmaAction,
    },
    actionStartState: request.teachingAction.startState,
    actionEndState: request.teachingAction.endState,
    motionIntent,
    motionVector: request.renderHints.motionDirection || request.teachingAction.relationships.find((entry) => entry.motionVector)?.motionVector || null,
    motionPath: request.teachingAction.relationships.map((entry) => ({
      relationshipId: entry.relationshipId,
      startPosition: entry.startPosition,
      endPosition: entry.endPosition,
    })),
    startState: request.teachingAction.startState,
    endState: request.teachingAction.endState,
    holdDurationMs: motionIntent === "CONTACT_OBJECT" ? 800 : 400,
    previousFrameReference: request.continuity.previousScene?.approvedFrameReference || null,
    nextSceneTransitionIntent: request.sceneIndex < 6 ? "CONTINUITY_PRESERVING_CUT" : "LESSON_END_HOLD",
    recommendedClipDurationMs,
    narrationWindowMs: {
      start: 300,
      end: Math.max(800, recommendedClipDurationMs - 300),
    },
    animationHints: {
      preserveIdentity: true,
      preserveEnvironmentLayout: true,
      preserveObjectContinuity: true,
      actionRelationshipIds: request.teachingAction.relationships.map((entry) => entry.relationshipId),
    },
  };
}

function validateProductionSceneVideoMetadata(metadata) {
  const errors = [];
  const add = (path, code) => errors.push({ path, code });
  if (!metadata || typeof metadata !== "object" || Array.isArray(metadata)) return { valid: false, errors: [{ path: "videoReadyMetadata", code: "INVALID_OBJECT" }] };
  if (!MOTION_INTENTS.includes(metadata.motionIntent)) add("videoReadyMetadata.motionIntent", "INVALID_MOTION_INTENT");
  if (!/^[a-f0-9]{64}$/.test(metadata.continuityFingerprint || "")) add("videoReadyMetadata.continuityFingerprint", "INVALID_CONTINUITY_FINGERPRINT");
  if (!Number.isInteger(metadata.recommendedClipDurationMs) || metadata.recommendedClipDurationMs <= 0) add("videoReadyMetadata.recommendedClipDurationMs", "INVALID_DURATION");
  if (!Number.isInteger(metadata.holdDurationMs) || metadata.holdDurationMs < 0) add("videoReadyMetadata.holdDurationMs", "INVALID_DURATION");
  if (!metadata.actionStartState || !metadata.actionEndState) add("videoReadyMetadata.actionState", "ACTION_STATE_REQUIRED");
  if (!(metadata.previousFrameReference === null || (typeof metadata.previousFrameReference === "string" && !/^(?:[A-Za-z]:[\\/]|[\\/]{2})/.test(metadata.previousFrameReference)))) add("videoReadyMetadata.previousFrameReference", "ABSOLUTE_PATH_FORBIDDEN");
  return { valid: errors.length === 0, errors };
}

module.exports = {
  MOTION_INTENTS,
  inferMotionIntent,
  buildProductionSceneVideoMetadata,
  validateProductionSceneVideoMetadata,
};
