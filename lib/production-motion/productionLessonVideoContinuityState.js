"use strict";

const crypto = require("crypto");

function stableStringify(value) {
  if (Array.isArray(value)) return `[${value.map(stableStringify).join(",")}]`;
  if (value && typeof value === "object") return `{${Object.keys(value).sort().map((key) => `${JSON.stringify(key)}:${stableStringify(value[key])}`).join(",")}}`;
  return JSON.stringify(value);
}

function createContinuitySnapshot(input) {
  const snapshot = {
    sceneId: input.sceneId,
    sceneIndex: input.sceneIndex,
    yimmaCanonicalFingerprint: input.yimmaCanonicalFingerprint,
    yimmaContinuityId: input.yimmaContinuityId,
    learnerContinuityId: input.learnerContinuityId,
    learnerClothing: input.learnerClothing,
    learnerHair: input.learnerHair,
    dominantHand: input.dominantHand,
    environmentContinuityId: input.environmentContinuityId,
    bathroomLayout: input.bathroomLayout,
    hairbrushContinuityId: input.hairbrushContinuityId,
    hairbrushAssetId: input.hairbrushAssetId,
    cameraLanguage: input.cameraLanguage,
    lightingIntent: input.lightingIntent,
    palette: [...input.palette],
    objectState: input.objectState,
    characterPositions: input.characterPositions,
    actionEndState: input.actionEndState,
  };
  snapshot.continuityFingerprint = crypto.createHash("sha256").update(stableStringify(snapshot)).digest("hex");
  return snapshot;
}

function buildProductionLessonVideoContinuityState(input) {
  const state = {
    contractName: "ProductionLessonVideoContinuityState",
    schemaVersion: "1.0.0",
    lessonProductionId: input.lessonProductionId,
    learnerIdentityAssetId: input.learnerIdentityAssetId,
    environmentAssetSemantic: input.environmentAssetSemantic,
    scenes: input.scenes.map(createContinuitySnapshot),
  };
  const validation = validateProductionLessonVideoContinuityState(state);
  if (!validation.valid) {
    const error = new Error(validation.errors.join(", "));
    error.code = "PRODUCTION_LESSON_VIDEO_CONTINUITY_INVALID";
    throw error;
  }
  return state;
}

function validateProductionLessonVideoContinuityState(value) {
  const errors = [];
  if (value?.contractName !== "ProductionLessonVideoContinuityState") errors.push("VIDEO_CONTINUITY_CONTRACT_INVALID");
  if (!Array.isArray(value?.scenes) || value.scenes.length === 0) errors.push("VIDEO_CONTINUITY_SCENES_REQUIRED");
  const stableFields = ["yimmaCanonicalFingerprint", "yimmaContinuityId", "learnerContinuityId", "learnerClothing", "learnerHair", "dominantHand", "environmentContinuityId", "bathroomLayout", "hairbrushContinuityId", "hairbrushAssetId", "cameraLanguage", "lightingIntent"];
  const first = value?.scenes?.[0];
  for (const [index, scene] of (value?.scenes || []).entries()) {
    if (scene.sceneIndex !== index + 1) errors.push(`VIDEO_CONTINUITY_SCENE_INDEX_INVALID:${index}`);
    if (!/^[a-f0-9]{64}$/.test(scene.continuityFingerprint || "")) errors.push(`VIDEO_CONTINUITY_FINGERPRINT_INVALID:${index}`);
    if (index > 0) for (const field of stableFields) if (stableStringify(scene[field]) !== stableStringify(first[field])) errors.push(`VIDEO_CONTINUITY_DRIFT:${field}:${index}`);
  }
  return { valid: errors.length === 0, errors };
}

module.exports = { stableStringify, createContinuitySnapshot, buildProductionLessonVideoContinuityState, validateProductionLessonVideoContinuityState };
