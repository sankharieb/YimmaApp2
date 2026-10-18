"use strict";

const { sha256 } = require("../learning-episode-timeline/canonicalSerialization");
const { ACTION_CLIP_CONTRACT, SCHEMA_VERSION, PHASE_MARKER } = require("./constants");

const CLIP_ERROR_CODES = Object.freeze({
  CONTRACT_INVALID: "MOTION_CLIP_SCHEMA_INVALID", TIMING_INVALID: "MOTION_CLIP_TIMING_INVALID", KEYFRAME_INVALID: "MOTION_CLIP_KEYFRAME_INVALID",
  SENSORY_INVALID: "MOTION_CLIP_SENSORY_INVALID", PROVIDER_CONTAMINATION: "MOTION_CLIP_PROVIDER_CONTAMINATION", INTEGRITY_MISMATCH: "MOTION_CLIP_INTEGRITY_MISMATCH",
});
function clone(value) { return JSON.parse(JSON.stringify(value)); }
function content(value) { return Object.fromEntries(Object.entries(value).filter(([key]) => key !== "clipId" && key !== "integrity")); }

function validateMotionActionClip(value) {
  const errors = [];
  const add = (code, path, message) => errors.push({ code, path, message });
  if (value?.contractName !== ACTION_CLIP_CONTRACT || value?.schemaVersion !== SCHEMA_VERSION || value?.phaseMarker !== PHASE_MARKER || !value?.semanticAction || !value?.actorPackageId) add(CLIP_ERROR_CODES.CONTRACT_INVALID, "clip", "MotionActionClip schema is invalid.");
  if (!Number.isInteger(value?.durationMs) || value.durationMs <= 0) add(CLIP_ERROR_CODES.TIMING_INVALID, "durationMs", "Clip duration must be positive integer milliseconds.");
  let priorTime = -1;
  for (const [index, frame] of (value?.keyframes || []).entries()) {
    if (!Number.isInteger(frame.timeMs) || frame.timeMs < 0 || frame.timeMs > value.durationMs || frame.timeMs <= priorTime || !Array.isArray(frame.jointStates) || !Array.isArray(frame.layerStates) || !Array.isArray(frame.socketStates) || !Array.isArray(frame.contactStates)) add(CLIP_ERROR_CODES.KEYFRAME_INVALID, `keyframes[${index}]`, "Keyframes must be ordered, normalized semantic states.");
    priorTime = frame.timeMs;
    for (const state of frame.jointStates || []) if (typeof state.rotationNormalized !== "number" || state.rotationNormalized < -1 || state.rotationNormalized > 1 || typeof state.translation?.x !== "number" || state.translation.x < -1 || state.translation.x > 1 || typeof state.translation?.y !== "number" || state.translation.y < -1 || state.translation.y > 1) add(CLIP_ERROR_CODES.KEYFRAME_INVALID, `keyframes[${index}].jointStates`, "Joint states must be normalized.");
  }
  if (!value?.sensory || value.sensory.flashing !== false || value.sensory.rapidMotion !== false || !Number.isInteger(value.sensory.repetitionCount)) add(CLIP_ERROR_CODES.SENSORY_INVALID, "sensory", "Clip sensory metadata is invalid.");
  const serialized = JSON.stringify(value || {}).toLowerCase();
  if (serialized.includes("openai") || serialized.includes("react native") || serialized.includes("expo") || /[a-z]:\\/i.test(serialized)) add(CLIP_ERROR_CODES.PROVIDER_CONTAMINATION, "clip", "Clip contains provider, renderer, or local-path data.");
  const expected = value && typeof value === "object" ? sha256(content(value)) : null;
  if (value?.clipId !== `motion_clip_${expected}` || value?.integrity?.semanticFingerprint !== expected) add(CLIP_ERROR_CODES.INTEGRITY_MISMATCH, "integrity", "Clip integrity does not match.");
  return { valid: errors.length === 0, errors };
}

function buildMotionActionClip(input) {
  const body = { contractName: ACTION_CLIP_CONTRACT, schemaVersion: SCHEMA_VERSION, phaseMarker: PHASE_MARKER, semanticAction: input.semanticAction, actorPackageId: input.actorPackageId, durationMs: input.durationMs, keyframes: clone(input.keyframes || []), contacts: clone(input.contacts || []), propAttachments: clone(input.propAttachments || []), constraints: clone(input.constraints || []), sensory: clone(input.sensory) };
  const fingerprint = sha256(body);
  const value = { ...body, clipId: `motion_clip_${fingerprint}`, integrity: { algorithm: "sha256", canonicalization: "stable_json_v1", semanticFingerprint: fingerprint } };
  const validation = validateMotionActionClip(value);
  if (!validation.valid) { const error = new Error(validation.errors.map((item) => item.code).join(", ")); error.errors = validation.errors; throw error; }
  return value;
}

module.exports = { CLIP_ERROR_CODES, buildMotionActionClip, validateMotionActionClip };
