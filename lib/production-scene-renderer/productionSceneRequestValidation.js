"use strict";

const {
  CONTRACT_NAMES,
  PRODUCTION_SCENE_RENDERER_SCHEMA_VERSION,
  REQUEST_PRODUCER,
  RESOLUTION_STATES,
  ACTION_PHASES,
  CAMERA_FRAMINGS,
  CAMERA_ANGLES,
  CLUTTER_LIMITS,
  AGE_BANDS,
  REPRESENTATION_STYLES,
  DOMINANT_HANDS,
  OBJECT_ROLES,
  DUPLICATE_POLICIES,
  PRODUCTION_QUALITY_REQUIREMENTS,
  PROVIDER_CONTAMINATION_FIELDS,
} = require("./types");
const { validateStudioResolvedReference } = require("./productionSceneReferenceValidation");
const { validateTeachingAction } = require("./teachingActionModel");
const { validateSceneContinuityState } = require("./sceneContinuityState");
const {
  createCollector,
  findForbiddenFieldPaths,
  isPlainObject,
  requireArray,
  requireBoolean,
  requireEnum,
  requireIsoTimestamp,
  requireNormalizedInsets,
  requireNormalizedRectangle,
  requireObject,
  requirePositiveInteger,
  requireString,
  requireStringArray,
} = require("./validationUtils");

function appendValidation(collector, result, sourcePrefix, targetPrefix) {
  result.errors.forEach((error) => {
    const suffix = error.path.startsWith(sourcePrefix) ? error.path.slice(sourcePrefix.length) : `.${error.path}`;
    collector.add(`${targetPrefix}${suffix}`, error.code, error.message);
  });
}

function validateOptionalReference(reference, path, collector) {
  if (reference === null || reference === undefined) return false;
  if (!isPlainObject(reference)) {
    collector.add(path, "INVALID_REFERENCE", `${path} must be null or a StudioResolvedReference`);
    return false;
  }
  appendValidation(collector, validateStudioResolvedReference(reference), "reference", path);
  return true;
}

function requireProductionReference(reference, path, collector) {
  if (!isPlainObject(reference)) return;
  collector.require(reference.editoriallyApproved === true, `${path}.editoriallyApproved`, "REFERENCE_NOT_APPROVED", `${path} must be editorially approved`);
  collector.require(reference.technicallyUsable === true, `${path}.technicallyUsable`, "REFERENCE_NOT_TECHNICALLY_USABLE", `${path} must be technically usable`);
  collector.require(reference.productionEligible === true, `${path}.productionEligible`, "REFERENCE_NOT_PRODUCTION_ELIGIBLE", `${path} must be production eligible`);
}

function validateReferenceArray(value, path, collector) {
  if (!requireArray(collector, value, path)) return;
  value.forEach((reference, index) => validateOptionalReference(reference, `${path}[${index}]`, collector));
}

function validateEducationalIntent(value, collector) {
  if (!requireObject(collector, value, "request.educationalIntent")) return;
  for (const field of ["scenePurpose", "teachingGoal", "learnerAction", "yimmaAction", "successCondition"]) {
    requireString(collector, value[field], `request.educationalIntent.${field}`);
  }
  for (const field of ["reinforcementIntent", "narrationIntent", "imitationPrompt"]) {
    collector.require(
      value[field] === null || (typeof value[field] === "string" && value[field].trim().length > 0),
      `request.educationalIntent.${field}`,
      "INVALID_OPTIONAL_INTENT",
      `request.educationalIntent.${field} must be null or a non-empty string`
    );
  }
  requireEnum(collector, value.actionPhase, ACTION_PHASES, "request.educationalIntent.actionPhase");
}

function validateEnvironmentObjectPolicy(value, collector) {
  if (!requireObject(collector, value, "request.scene.environmentObjectPolicy")) return;
  for (const field of ["integratedObjects", "separatelyRenderedObjects", "forbiddenDuplicates"]) {
    requireStringArray(collector, value[field], `request.scene.environmentObjectPolicy.${field}`);
  }
  if (Array.isArray(value.integratedObjects) && Array.isArray(value.separatelyRenderedObjects)) {
    const overlap = value.integratedObjects.filter((entry) => value.separatelyRenderedObjects.includes(entry));
    collector.require(
      overlap.length === 0,
      "request.scene.environmentObjectPolicy",
      "ENVIRONMENT_OBJECT_POLICY_CONFLICT",
      "an object cannot be both integrated and separately rendered"
    );
  }
}

function validateScene(value, resolved, collector) {
  if (!requireObject(collector, value, "request.scene")) return;
  requireString(collector, value.environmentSemanticName, "request.scene.environmentSemanticName");
  collector.require(
    value.environmentAssetId === null || (typeof value.environmentAssetId === "string" && value.environmentAssetId.trim().length > 0),
    "request.scene.environmentAssetId",
    "INVALID_OPTIONAL_ASSET_ID",
    "request.scene.environmentAssetId must be null or a non-empty string"
  );
  const hasEnvironmentReference = validateOptionalReference(value.environmentReference, "request.scene.environmentReference", collector);
  requireEnum(collector, value.cameraFraming, CAMERA_FRAMINGS, "request.scene.cameraFraming");
  requireEnum(collector, value.cameraAngle, CAMERA_ANGLES, "request.scene.cameraAngle");
  for (const field of ["compositionIntent", "lightingIntent"]) {
    requireString(collector, value[field], `request.scene.${field}`);
  }
  requireStringArray(collector, value.paletteIntent, "request.scene.paletteIntent");
  requireStringArray(collector, value.sensoryConstraints, "request.scene.sensoryConstraints");
  requireEnum(collector, value.clutterLimit, CLUTTER_LIMITS, "request.scene.clutterLimit");
  validateEnvironmentObjectPolicy(value.environmentObjectPolicy, collector);
  if (resolved) {
    requireString(collector, value.environmentAssetId, "request.scene.environmentAssetId");
    collector.require(hasEnvironmentReference, "request.scene.environmentReference", "RESOLVED_REFERENCE_REQUIRED", "RESOLVED requests require an environment reference");
    requireProductionReference(value.environmentReference, "request.scene.environmentReference", collector);
  }
  if (hasEnvironmentReference && value.environmentAssetId) {
    collector.require(
      value.environmentReference.assetId === value.environmentAssetId,
      "request.scene.environmentAssetId",
      "REFERENCE_ASSET_ID_MISMATCH",
      "environmentAssetId must match environmentReference.assetId"
    );
  }
}

function validateYimma(value, resolved, collector) {
  if (!requireObject(collector, value, "request.yimma")) return;
  collector.require(value.characterId === "yimma", "request.yimma.characterId", "INVALID_CHARACTER_ID", "request.yimma.characterId must be yimma");
  for (const field of ["canonicalIdentityId", "requiredPoseSemantic"]) {
    requireString(collector, value[field], `request.yimma.${field}`);
  }
  for (const field of ["poseAssetId", "expressionSemantic", "expressionAssetId"]) {
    collector.require(
      value[field] === null || (typeof value[field] === "string" && value[field].trim().length > 0),
      `request.yimma.${field}`,
      "INVALID_OPTIONAL_STRING",
      `request.yimma.${field} must be null or a non-empty string`
    );
  }
  requireBoolean(collector, value.identityLockRequired, "request.yimma.identityLockRequired");
  collector.require(value.identityLockRequired === true, "request.yimma.identityLockRequired", "IDENTITY_LOCK_REQUIRED", "Yimma identityLockRequired must be true");
  const hasPose = validateOptionalReference(value.poseReference, "request.yimma.poseReference", collector);
  const hasExpression = validateOptionalReference(value.expressionReference, "request.yimma.expressionReference", collector);
  for (const field of ["canonicalReferenceIds", "materialReferenceIds", "proportionRules", "forbiddenIdentityDriftRules"]) {
    requireStringArray(collector, value[field], `request.yimma.${field}`);
  }
  validateReferenceArray(value.canonicalReferences, "request.yimma.canonicalReferences", collector);
  validateReferenceArray(value.materialReferences, "request.yimma.materialReferences", collector);
  if (resolved) {
    requireString(collector, value.poseAssetId, "request.yimma.poseAssetId");
    collector.require(hasPose, "request.yimma.poseReference", "RESOLVED_REFERENCE_REQUIRED", "RESOLVED requests require a Yimma pose reference");
    collector.require(Array.isArray(value.canonicalReferences) && value.canonicalReferences.length > 0, "request.yimma.canonicalReferences", "RESOLVED_REFERENCE_REQUIRED", "RESOLVED requests require canonical Yimma references");
    requireProductionReference(value.poseReference, "request.yimma.poseReference", collector);
    (value.canonicalReferences || []).forEach((reference, index) => requireProductionReference(reference, `request.yimma.canonicalReferences[${index}]`, collector));
    (value.materialReferences || []).forEach((reference, index) => requireProductionReference(reference, `request.yimma.materialReferences[${index}]`, collector));
    if (value.expressionSemantic !== null || value.expressionAssetId !== null) {
      collector.require(hasExpression, "request.yimma.expressionReference", "RESOLVED_REFERENCE_REQUIRED", "requested Yimma expression must be resolved");
      requireString(collector, value.expressionAssetId, "request.yimma.expressionAssetId");
      requireProductionReference(value.expressionReference, "request.yimma.expressionReference", collector);
    }
  }
  if (hasPose && value.poseAssetId) {
    collector.require(value.poseReference.assetId === value.poseAssetId, "request.yimma.poseAssetId", "REFERENCE_ASSET_ID_MISMATCH", "poseAssetId must match poseReference.assetId");
  }
  if (hasExpression && value.expressionAssetId) {
    collector.require(value.expressionReference.assetId === value.expressionAssetId, "request.yimma.expressionAssetId", "REFERENCE_ASSET_ID_MISMATCH", "expressionAssetId must match expressionReference.assetId");
  }
}

function isForbiddenRealChildReference(reference) {
  if (!isPlainObject(reference)) return false;
  const markers = [reference.referenceRole, ...(reference.tags || [])]
    .map((value) => String(value || "").toLowerCase().replace(/[-\s]+/g, "_"));
  return markers.some((marker) => ["real_child_photo", "child_photo", "personal_photo", "biometric_reference"].includes(marker));
}

function validateLearner(value, resolved, collector) {
  if (!requireObject(collector, value, "request.learner")) return;
  for (const field of [
    "learnerRepresentationId",
    "learnerContinuityId",
    "bodyPoseSemantic",
    "expressionSemantic",
    "handAction",
    "headDirection",
    "bodyDirection",
  ]) {
    requireString(collector, value[field], `request.learner.${field}`);
  }
  requireEnum(collector, value.ageBand, AGE_BANDS, "request.learner.ageBand");
  requireEnum(collector, value.representationStyle, REPRESENTATION_STYLES, "request.learner.representationStyle");
  requireEnum(collector, value.dominantHand, DOMINANT_HANDS, "request.learner.dominantHand");
  requireStringArray(collector, value.canonicalReferenceIds, "request.learner.canonicalReferenceIds");
  validateReferenceArray(value.canonicalReferences, "request.learner.canonicalReferences", collector);
  validateReferenceArray(value.bodyPoseReferences, "request.learner.bodyPoseReferences", collector);
  requireStringArray(collector, value.childSafeRepresentationRules, "request.learner.childSafeRepresentationRules");
  requireStringArray(collector, value.forbiddenTraits, "request.learner.forbiddenTraits");
  if (requireObject(collector, value.clothingLock, "request.learner.clothingLock")) {
    requireString(collector, value.clothingLock.clothingContinuityId, "request.learner.clothingLock.clothingContinuityId");
    requireString(collector, value.clothingLock.description, "request.learner.clothingLock.description");
    requireStringArray(collector, value.clothingLock.lockedColors, "request.learner.clothingLock.lockedColors");
    requireStringArray(collector, value.clothingLock.lockedGarments, "request.learner.clothingLock.lockedGarments");
  }
  const learnerReferences = [...(value.canonicalReferences || []), ...(value.bodyPoseReferences || [])];
  collector.require(
    !learnerReferences.some(isForbiddenRealChildReference),
    "request.learner",
    "REAL_CHILD_PHOTO_FORBIDDEN",
    "real child photo or biometric references are not permitted in the V1 learner contract"
  );
  if (resolved) {
    collector.require(Array.isArray(value.canonicalReferences) && value.canonicalReferences.length > 0, "request.learner.canonicalReferences", "RESOLVED_REFERENCE_REQUIRED", "RESOLVED requests require canonical learner references");
    collector.require(Array.isArray(value.bodyPoseReferences) && value.bodyPoseReferences.length > 0, "request.learner.bodyPoseReferences", "RESOLVED_REFERENCE_REQUIRED", "RESOLVED requests require learner body-pose references");
    (value.canonicalReferences || []).forEach((reference, index) => requireProductionReference(reference, `request.learner.canonicalReferences[${index}]`, collector));
    (value.bodyPoseReferences || []).forEach((reference, index) => requireProductionReference(reference, `request.learner.bodyPoseReferences[${index}]`, collector));
  }
}

function validateObjects(value, resolved, collector) {
  if (!requireArray(collector, value, "request.objects")) return;
  const instanceIds = new Set();
  const continuityBindings = new Map();
  value.forEach((object, index) => {
    const path = `request.objects[${index}]`;
    if (!requireObject(collector, object, path)) return;
    for (const field of ["objectInstanceId", "semanticName", "interactionType", "relativePlacementIntent", "scaleIntent", "continuityId"]) {
      requireString(collector, object[field], `${path}.${field}`);
    }
    collector.require(object.assetId === null || (typeof object.assetId === "string" && object.assetId.trim().length > 0), `${path}.assetId`, "INVALID_OPTIONAL_ASSET_ID", `${path}.assetId must be null or a non-empty string`);
    requireEnum(collector, object.role, OBJECT_ROLES, `${path}.role`);
    requireBoolean(collector, object.required, `${path}.required`);
    requireBoolean(collector, object.handContactRequired, `${path}.handContactRequired`);
    requireBoolean(collector, object.headContactRequired, `${path}.headContactRequired`);
    collector.require(object.targetBodyRegion === null || (typeof object.targetBodyRegion === "string" && object.targetBodyRegion.trim().length > 0), `${path}.targetBodyRegion`, "INVALID_TARGET_BODY_REGION", `${path}.targetBodyRegion must be null or a non-empty string`);
    requireEnum(collector, object.duplicatePolicy, DUPLICATE_POLICIES, `${path}.duplicatePolicy`);
    const hasReference = validateOptionalReference(object.reference, `${path}.reference`, collector);
    if (resolved && object.required) {
      requireString(collector, object.assetId, `${path}.assetId`);
      collector.require(hasReference, `${path}.reference`, "RESOLVED_REFERENCE_REQUIRED", `${path} requires a resolved Studio reference`);
      requireProductionReference(object.reference, `${path}.reference`, collector);
    }
    if (hasReference && object.assetId) {
      collector.require(object.reference.assetId === object.assetId, `${path}.assetId`, "REFERENCE_ASSET_ID_MISMATCH", `${path}.assetId must match reference.assetId`);
    }
    if (instanceIds.has(object.objectInstanceId)) collector.add(`${path}.objectInstanceId`, "DUPLICATE_OBJECT_INSTANCE_ID", "objectInstanceId values must be unique");
    instanceIds.add(object.objectInstanceId);
    const previousAssetId = continuityBindings.get(object.continuityId);
    if (previousAssetId && object.assetId && previousAssetId !== object.assetId) {
      collector.add(`${path}.continuityId`, "OBJECT_CONTINUITY_COLLISION", "one continuityId cannot map to multiple asset IDs");
    }
    if (object.assetId) continuityBindings.set(object.continuityId, object.assetId);
  });
}

function validateCompanion(value, resolved, collector) {
  if (value === null || value === undefined) return;
  if (!requireObject(collector, value, "request.companion")) return;
  requireString(collector, value.semanticName, "request.companion.semanticName");
  requireString(collector, value.companionId, "request.companion.companionId");
  requireBoolean(collector, value.required, "request.companion.required");
  collector.require(value.assetId === null || (typeof value.assetId === "string" && value.assetId.trim().length > 0), "request.companion.assetId", "INVALID_OPTIONAL_ASSET_ID", "request.companion.assetId must be null or a non-empty string");
  const hasReference = validateOptionalReference(value.reference, "request.companion.reference", collector);
  if (resolved && value.required) {
    requireString(collector, value.assetId, "request.companion.assetId");
    collector.require(hasReference, "request.companion.reference", "RESOLVED_REFERENCE_REQUIRED", "a required companion must have a resolved Studio reference");
    requireProductionReference(value.reference, "request.companion.reference", collector);
  }
  if (hasReference && value.assetId) {
    collector.require(value.reference.assetId === value.assetId, "request.companion.assetId", "REFERENCE_ASSET_ID_MISMATCH", "companion assetId must match reference.assetId");
  }
}

function validateQuality(value, collector) {
  if (!requireObject(collector, value, "request.quality")) return;
  Object.entries(PRODUCTION_QUALITY_REQUIREMENTS).forEach(([field, expected]) => {
    collector.require(value[field] === expected, `request.quality.${field}`, "INVALID_PRODUCTION_QUALITY_REQUIREMENT", `request.quality.${field} must be ${JSON.stringify(expected)}`);
  });
}

function validateScaleRange(value, path, collector) {
  if (!requireObject(collector, value, path)) return;
  for (const field of ["min", "max"]) {
    collector.require(typeof value[field] === "number" && Number.isFinite(value[field]) && value[field] > 0 && value[field] <= 1, `${path}.${field}`, "INVALID_SCALE_RANGE", `${path}.${field} must be within (0, 1]`);
  }
  if (typeof value.min === "number" && typeof value.max === "number") {
    collector.require(value.min <= value.max, path, "INVALID_SCALE_RANGE", `${path}.min must be <= max`);
  }
}

function validateRenderHints(value, collector) {
  if (!requireObject(collector, value, "request.renderHints")) return;
  requireString(collector, value.aspectRatio, "request.renderHints.aspectRatio");
  requirePositiveInteger(collector, value.width, "request.renderHints.width");
  requirePositiveInteger(collector, value.height, "request.renderHints.height");
  requireNormalizedInsets(collector, value.safeArea, "request.renderHints.safeArea");
  requireNormalizedRectangle(collector, value.reservedCaptionArea, "request.renderHints.reservedCaptionArea", true);
  requireNormalizedRectangle(collector, value.visualFocusRegion, "request.renderHints.visualFocusRegion");
  if (value.motionDirection !== null) {
    if (requireObject(collector, value.motionDirection, "request.renderHints.motionDirection")) {
      for (const axis of ["x", "y"]) {
        collector.require(typeof value.motionDirection[axis] === "number" && value.motionDirection[axis] >= -1 && value.motionDirection[axis] <= 1, `request.renderHints.motionDirection.${axis}`, "INVALID_MOTION_DIRECTION", `request.renderHints.motionDirection.${axis} must be within -1..1`);
      }
    }
  }
  validateScaleRange(value.primarySubjectScaleRange, "request.renderHints.primarySubjectScaleRange", collector);
  validateScaleRange(value.learnerScaleRange, "request.renderHints.learnerScaleRange", collector);
}

function validateProductionSceneRenderRequest(request) {
  const collector = createCollector();
  if (!requireObject(collector, request, "request")) return collector.result();
  collector.require(request.contractName === CONTRACT_NAMES.RENDER_REQUEST, "request.contractName", "INVALID_CONTRACT_NAME", `request.contractName must be ${CONTRACT_NAMES.RENDER_REQUEST}`);
  collector.require(request.schemaVersion === PRODUCTION_SCENE_RENDERER_SCHEMA_VERSION, "request.schemaVersion", "INVALID_SCHEMA_VERSION", `request.schemaVersion must be ${PRODUCTION_SCENE_RENDERER_SCHEMA_VERSION}`);
  collector.require(request.producer === REQUEST_PRODUCER, "request.producer", "INVALID_PRODUCER", `request.producer must be ${REQUEST_PRODUCER}`);
  requireEnum(collector, request.resolutionState, RESOLUTION_STATES, "request.resolutionState");
  for (const field of ["sceneRenderRequestId", "missionId", "lessonProductionId", "lessonPackageId", "sceneId"]) {
    requireString(collector, request[field], `request.${field}`);
  }
  requirePositiveInteger(collector, request.sceneIndex, "request.sceneIndex");
  requireIsoTimestamp(collector, request.createdAt, "request.createdAt");
  requirePositiveInteger(collector, request.requestRevision, "request.requestRevision");
  const resolved = request.resolutionState === "RESOLVED";
  validateEducationalIntent(request.educationalIntent, collector);
  validateScene(request.scene, resolved, collector);
  validateYimma(request.yimma, resolved, collector);
  validateLearner(request.learner, resolved, collector);
  validateObjects(request.objects, resolved, collector);
  validateCompanion(request.companion, resolved, collector);
  appendValidation(collector, validateTeachingAction(request.teachingAction), "action", "request.teachingAction");
  appendValidation(collector, validateSceneContinuityState(request.continuity), "state", "request.continuity");
  validateQuality(request.quality, collector);
  validateRenderHints(request.renderHints, collector);
  findForbiddenFieldPaths(request, PROVIDER_CONTAMINATION_FIELDS, "request").forEach((path) => {
    collector.add(path, "PROVIDER_CONTAMINATION", `${path} is provider-specific and forbidden in ProductionSceneRenderRequest`);
  });
  return collector.result();
}

module.exports = {
  validateProductionSceneRenderRequest,
};
