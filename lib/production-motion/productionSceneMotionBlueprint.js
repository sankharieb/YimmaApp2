"use strict";

const crypto = require("crypto");
const { stableStringify } = require("./productionLessonVideoContinuityState");
const { validateProductionSceneTransitionIntent } = require("./productionSceneTransitionIntent");

const CAMERA_INTENTS = Object.freeze(["STATIC", "SLOW_PUSH_IN", "SLOW_PULL_BACK", "PAN_LEFT", "PAN_RIGHT", "FOLLOW_ACTION", "REFRAME_TO_CONTACT", "REFRAME_TO_RESULT"]);
const NARRATION_RELATIONSHIPS = Object.freeze(["BEFORE_ACTION", "DURING_ACTION", "AFTER_ACTION", "BEFORE_AND_DURING"]);
const FORBIDDEN_FIELDS = Object.freeze(["provider", "providerId", "model", "modelId", "prompt", "endpoint", "apiKey", "url", "credentials"]);

function findForbiddenFields(value, path = "blueprint", output = []) {
  if (Array.isArray(value)) value.forEach((item, index) => findForbiddenFields(item, `${path}[${index}]`, output));
  else if (value && typeof value === "object") for (const [key, item] of Object.entries(value)) {
    if (FORBIDDEN_FIELDS.some((field) => field.toLowerCase() === key.toLowerCase())) output.push(`${path}.${key}`);
    findForbiddenFields(item, `${path}.${key}`, output);
  }
  return output;
}

function buildProductionSceneMotionBlueprint(input) {
  const body = {
    contractName: "ProductionSceneMotionBlueprint",
    schemaVersion: "1.0.0",
    lessonProductionId: input.lessonProductionId,
    sceneId: input.sceneId,
    sceneIndex: input.sceneIndex,
    educationalGoal: input.educationalGoal,
    durationIntent: input.durationIntent,
    characters: input.characters,
    objects: input.objects,
    camera: input.camera,
    teachingAction: input.teachingAction,
    continuity: input.continuity,
    timing: input.timing,
    narrationWindow: input.narrationWindow,
    holds: input.holds,
    transitions: input.transitions,
    constraints: input.constraints,
    qualityRequirements: input.qualityRequirements,
    motionBlueprintReady: true,
    animationExecutionEligible: input.approvedProductionFrame?.approvalState === "APPROVED" && input.approvedProductionFrame?.animationSourceEligible === true,
    approvedProductionFrameId: input.approvedProductionFrame?.approvedFrameId || null,
    networkCalls: 0,
    imageGeneration: false,
    videoGeneration: false,
  };
  const digest = crypto.createHash("sha256").update(stableStringify(body)).digest("hex");
  const blueprint = { ...body, motionBlueprintId: `production_scene_motion_${digest.slice(0, 20)}`, specificationSha256: digest };
  const validation = validateProductionSceneMotionBlueprint(blueprint);
  if (!validation.valid) {
    const error = new Error(validation.errors.join(", "));
    error.code = "PRODUCTION_SCENE_MOTION_BLUEPRINT_INVALID";
    throw error;
  }
  return blueprint;
}

function validateProductionSceneMotionBlueprint(value) {
  const errors = [];
  if (value?.contractName !== "ProductionSceneMotionBlueprint") errors.push("MOTION_BLUEPRINT_CONTRACT_INVALID");
  if (!Number.isInteger(value?.sceneIndex) || value.sceneIndex < 1) errors.push("MOTION_BLUEPRINT_SCENE_INDEX_INVALID");
  if (!Array.isArray(value?.characters) || value.characters.length === 0) errors.push("MOTION_BLUEPRINT_CHARACTERS_REQUIRED");
  if (!Array.isArray(value?.objects)) errors.push("MOTION_BLUEPRINT_OBJECTS_REQUIRED");
  if (!CAMERA_INTENTS.includes(value?.camera?.intent)) errors.push("MOTION_BLUEPRINT_CAMERA_INVALID");
  const timing = value?.timing || {};
  for (const field of ["sceneDurationMs", "introHoldMs", "actionStartMs", "actionDurationMs", "reinforcementHoldMs", "transitionDurationMs"]) if (!Number.isInteger(timing[field]) || timing[field] < 0) errors.push(`MOTION_BLUEPRINT_TIMING_INVALID:${field}`);
  if (timing.actionStartMs !== timing.introHoldMs || timing.introHoldMs + timing.actionDurationMs + timing.reinforcementHoldMs + timing.transitionDurationMs !== timing.sceneDurationMs) errors.push("MOTION_BLUEPRINT_TIMING_SUM_INVALID");
  const narration = value?.narrationWindow || {};
  if (!NARRATION_RELATIONSHIPS.includes(narration.actionNarrationRelationship) || narration.narrationStartMs < 0 || narration.narrationEndMs > timing.sceneDurationMs || narration.narrationEndMs <= narration.narrationStartMs) errors.push("MOTION_BLUEPRINT_NARRATION_WINDOW_INVALID");
  for (const transition of [value?.transitions?.incoming, value?.transitions?.outgoing].filter(Boolean)) if (!validateProductionSceneTransitionIntent(transition).valid) errors.push("MOTION_BLUEPRINT_TRANSITION_INVALID");
  if (value?.animationExecutionEligible !== false && !value?.approvedProductionFrameId) errors.push("APPROVED_PRODUCTION_FRAME_REQUIRED");
  if (findForbiddenFields(value).length) errors.push("MOTION_BLUEPRINT_PROVIDER_CONTAMINATION");
  return { valid: errors.length === 0, errors };
}

module.exports = { CAMERA_INTENTS, NARRATION_RELATIONSHIPS, FORBIDDEN_FIELDS, findForbiddenFields, buildProductionSceneMotionBlueprint, validateProductionSceneMotionBlueprint };
