"use strict";

const { AGE_BANDS, DOMINANT_HANDS } = require("./types");
const {
  createCollector,
  isPlainObject,
  requireArray,
  requireBoolean,
  requireEnum,
  requireObject,
  requirePositiveInteger,
  requireString,
  requireStringArray,
} = require("./validationUtils");

const REJECTED_OR_FAILED_STATUSES = Object.freeze([
  "FAILED",
  "REJECTED_BY_RENDERER",
  "REJECTED_BY_QUALITY_GATE",
]);
const ORIENTATION_FLIP_PERMISSION = "ALLOW_ENVIRONMENT_ORIENTATION_FLIP";

function clone(value) {
  return JSON.parse(JSON.stringify(value));
}

function deriveNextSceneContinuityFromResolvedScene(nextSceneRequest, previousResolution) {
  const previousRequest = previousResolution?.resolvedRequest;
  const referencePackage = previousResolution?.referencePackage;
  if (previousResolution?.ok !== true || !previousRequest || !referencePackage) {
    throw new Error("PREVIOUS_SCENE_RESOLUTION_REQUIRED");
  }
  if (!nextSceneRequest?.continuity?.previousScene?.continuityEvidence) {
    throw new Error("NEXT_SCENE_PREVIOUS_CONTINUITY_EVIDENCE_REQUIRED");
  }

  const packageObjectIds = new Set((referencePackage.objects || []).map((reference) => reference.assetId));
  const bindings = (previousRequest.continuity?.objects || []).map((continuityObject) => {
    const resolvedObject = (previousRequest.objects || []).find(
      (object) => object.continuityId === continuityObject.continuityId
    );
    const assetId = resolvedObject?.assetId || continuityObject.assetId;
    if (!packageObjectIds.has(assetId)) {
      throw new Error(`PREVIOUS_SCENE_OBJECT_NOT_IN_REFERENCE_PACKAGE:${continuityObject.continuityId}`);
    }
    return { continuityId: continuityObject.continuityId, assetId };
  });

  const derived = clone(nextSceneRequest);
  const evidence = derived.continuity.previousScene.continuityEvidence;
  evidence.yimmaContinuityId = previousRequest.continuity.yimma.continuityId;
  evidence.learnerContinuityId = previousRequest.continuity.learner.continuityId;
  evidence.environmentContinuityId = previousRequest.continuity.environment.continuityId;
  evidence.environmentSpatialOrientation = previousRequest.continuity.environment.spatialOrientation;
  evidence.objectBindings = clone(bindings);

  bindings.forEach((binding) => {
    const continuityObject = derived.continuity.objects.find(
      (object) => object.continuityId === binding.continuityId
    );
    const sceneObject = derived.objects.find(
      (object) => object.continuityId === binding.continuityId
    );
    if (!continuityObject || !sceneObject) {
      throw new Error(`NEXT_SCENE_OBJECT_CONTINUITY_ID_MISSING:${binding.continuityId}`);
    }
    continuityObject.assetId = binding.assetId;
    sceneObject.assetId = binding.assetId;
    sceneObject.reference = null;
  });

  return derived;
}

function validateYimmaContinuity(value, path, collector) {
  if (!requireObject(collector, value, path)) return;
  for (const field of ["continuityId", "canonicalIdentityId", "appearanceFingerprint"]) {
    requireString(collector, value[field], `${path}.${field}`);
  }
  for (const field of ["referenceIds", "proportionRules", "materialRules", "permittedPoseChanges"]) {
    requireStringArray(collector, value[field], `${path}.${field}`);
  }
}

function validateLearnerContinuity(value, path, collector) {
  if (!requireObject(collector, value, path)) return;
  for (const field of [
    "continuityId",
    "appearanceFingerprint",
    "faceDefinition",
    "hairDefinition",
    "clothingDefinition",
    "bodyProportionDefinition",
  ]) {
    requireString(collector, value[field], `${path}.${field}`);
  }
  requireStringArray(collector, value.canonicalReferenceIds, `${path}.canonicalReferenceIds`);
  requireEnum(collector, value.ageBand, AGE_BANDS, `${path}.ageBand`);
  requireEnum(collector, value.dominantHand, DOMINANT_HANDS, `${path}.dominantHand`);
}

function validateEnvironmentContinuity(value, path, collector) {
  if (!requireObject(collector, value, path)) return;
  for (const field of ["continuityId", "environmentAssetId", "layoutFingerprint", "spatialOrientation"]) {
    requireString(collector, value[field], `${path}.${field}`);
  }
  requireStringArray(collector, value.fixedFeatures, `${path}.fixedFeatures`);
  requireStringArray(collector, value.forbiddenDuplicateFeatures, `${path}.forbiddenDuplicateFeatures`);
}

function validateObjectContinuity(value, path, collector) {
  if (!requireObject(collector, value, path)) return;
  for (const field of [
    "continuityId",
    "assetId",
    "appearanceFingerprint",
    "scaleClass",
    "handedness",
    "lastKnownState",
  ]) {
    requireString(collector, value[field], `${path}.${field}`);
  }
}

function validateScaleRange(value, path, collector) {
  if (!requireObject(collector, value, path)) return;
  for (const field of ["min", "max"]) {
    collector.require(
      typeof value[field] === "number" && Number.isFinite(value[field]) && value[field] > 0,
      `${path}.${field}`,
      "INVALID_SCALE_RANGE",
      `${path}.${field} must be a positive number`
    );
  }
  if (typeof value.min === "number" && typeof value.max === "number") {
    collector.require(value.min <= value.max, path, "INVALID_SCALE_RANGE", `${path}.min must be <= max`);
  }
}

function validateVisualLanguage(value, path, collector) {
  if (!requireObject(collector, value, path)) return;
  for (const field of ["lightingIntent", "realismStyle", "cameraLanguage", "spatialOrientation"]) {
    requireString(collector, value[field], `${path}.${field}`);
  }
  requireStringArray(collector, value.palette, `${path}.palette`);
  if (requireObject(collector, value.characterScaleRanges, `${path}.characterScaleRanges`)) {
    validateScaleRange(value.characterScaleRanges.yimma, `${path}.characterScaleRanges.yimma`, collector);
    validateScaleRange(value.characterScaleRanges.learner, `${path}.characterScaleRanges.learner`, collector);
  }
  if (requireObject(collector, value.horizonRange, `${path}.horizonRange`)) {
    for (const field of ["min", "max"]) {
      collector.require(
        typeof value.horizonRange[field] === "number" && value.horizonRange[field] >= 0 && value.horizonRange[field] <= 1,
        `${path}.horizonRange.${field}`,
        "INVALID_HORIZON_RANGE",
        `${path}.horizonRange.${field} must be within 0..1`
      );
    }
    if (typeof value.horizonRange.min === "number" && typeof value.horizonRange.max === "number") {
      collector.require(
        value.horizonRange.min <= value.horizonRange.max,
        `${path}.horizonRange`,
        "INVALID_HORIZON_RANGE",
        `${path}.horizonRange.min must be <= max`
      );
    }
  }
}

function validatePreviousScene(previousScene, state, collector) {
  if (previousScene === null) return;
  if (!requireObject(collector, previousScene, "state.previousScene")) return;
  requireString(collector, previousScene.sceneRenderResultId, "state.previousScene.sceneRenderResultId");
  requireString(collector, previousScene.sceneRenderStatus, "state.previousScene.sceneRenderStatus");
  requireBoolean(collector, previousScene.approvedForReview, "state.previousScene.approvedForReview");
  requireString(collector, previousScene.approvedFrameReference, "state.previousScene.approvedFrameReference");
  if (!requireObject(collector, previousScene.continuityEvidence, "state.previousScene.continuityEvidence")) return;

  const evidence = previousScene.continuityEvidence;
  for (const field of [
    "yimmaContinuityId",
    "learnerContinuityId",
    "environmentContinuityId",
    "environmentSpatialOrientation",
  ]) {
    requireString(collector, evidence[field], `state.previousScene.continuityEvidence.${field}`);
  }
  requireArray(collector, evidence.objectBindings, "state.previousScene.continuityEvidence.objectBindings");

  collector.require(
    !REJECTED_OR_FAILED_STATUSES.includes(previousScene.sceneRenderStatus),
    "state.previousScene.sceneRenderStatus",
    "REJECTED_FRAME_CONTINUITY_EVIDENCE",
    "a rejected or failed frame cannot become continuity evidence"
  );
  collector.require(
    previousScene.approvedForReview === true,
    "state.previousScene.approvedForReview",
    "UNAPPROVED_FRAME_CONTINUITY_EVIDENCE",
    "previous continuity evidence must come from a frame approved for review"
  );

  const stableIds = [
    [evidence.yimmaContinuityId, state.yimma?.continuityId, "yimma"],
    [evidence.learnerContinuityId, state.learner?.continuityId, "learner"],
    [evidence.environmentContinuityId, state.environment?.continuityId, "environment"],
  ];
  stableIds.forEach(([previousId, currentId, label]) => {
    collector.require(
      previousId === currentId,
      `state.${label}.continuityId`,
      "CONTINUITY_ID_DRIFT",
      `${label} continuity ID must remain stable`
    );
  });

  const flipAllowed = Array.isArray(state.permittedChanges) && state.permittedChanges.includes(ORIENTATION_FLIP_PERMISSION);
  collector.require(
    flipAllowed || evidence.environmentSpatialOrientation === state.environment?.spatialOrientation,
    "state.environment.spatialOrientation",
    "ENVIRONMENT_ORIENTATION_FLIP",
    "environment orientation cannot flip without explicit permission"
  );

  if (Array.isArray(evidence.objectBindings)) {
    const current = new Map((state.objects || []).map((object) => [object.continuityId, object.assetId]));
    evidence.objectBindings.forEach((binding, index) => {
      const path = `state.previousScene.continuityEvidence.objectBindings[${index}]`;
      if (!requireObject(collector, binding, path)) return;
      requireString(collector, binding.continuityId, `${path}.continuityId`);
      requireString(collector, binding.assetId, `${path}.assetId`);
      if (current.has(binding.continuityId)) {
        collector.require(
          current.get(binding.continuityId) === binding.assetId,
          path,
          "OBJECT_ASSET_CONTINUITY_DRIFT",
          "an object continuity ID must remain bound to the same asset ID"
        );
      }
    });
  }
}

function validateSceneContinuityState(state) {
  const collector = createCollector();
  if (!requireObject(collector, state, "state")) return collector.result();
  requireString(collector, state.continuityStateId, "state.continuityStateId");
  requireString(collector, state.lessonProductionId, "state.lessonProductionId");
  requirePositiveInteger(collector, state.sequenceRevision, "state.sequenceRevision");
  validateYimmaContinuity(state.yimma, "state.yimma", collector);
  validateLearnerContinuity(state.learner, "state.learner", collector);
  validateEnvironmentContinuity(state.environment, "state.environment", collector);

  const objectBindings = new Map();
  if (requireArray(collector, state.objects, "state.objects")) {
    state.objects.forEach((object, index) => {
      const path = `state.objects[${index}]`;
      validateObjectContinuity(object, path, collector);
      if (isPlainObject(object) && typeof object.continuityId === "string") {
        const existing = objectBindings.get(object.continuityId);
        if (existing && existing !== object.assetId) {
          collector.add(path, "OBJECT_CONTINUITY_COLLISION", "the same object continuity ID cannot map to two asset IDs");
        }
        objectBindings.set(object.continuityId, object.assetId);
      }
    });
  }

  validateVisualLanguage(state.visualLanguage, "state.visualLanguage", collector);
  requireStringArray(collector, state.lockedRules, "state.lockedRules");
  requireStringArray(collector, state.permittedChanges, "state.permittedChanges");
  validatePreviousScene(state.previousScene, state, collector);

  if (state.environment?.spatialOrientation && state.visualLanguage?.spatialOrientation) {
    collector.require(
      state.environment.spatialOrientation === state.visualLanguage.spatialOrientation,
      "state.visualLanguage.spatialOrientation",
      "INTERNAL_ORIENTATION_MISMATCH",
      "visual-language and environment spatial orientation must agree"
    );
  }
  return collector.result();
}

module.exports = {
  ORIENTATION_FLIP_PERMISSION,
  deriveNextSceneContinuityFromResolvedScene,
  validateSceneContinuityState,
};
