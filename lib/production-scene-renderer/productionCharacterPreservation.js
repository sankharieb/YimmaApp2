"use strict";

const { validateSceneContinuityState } = require("./sceneContinuityState");
const {
  createCollector, findForbiddenFieldPaths, requireArray, requireBoolean, requireEnum, requireNormalizedRectangle,
  requireObject, requirePositiveInteger, requireString, requireStringArray,
} = require("./validationUtils");

const PRESERVATION_STATUSES = Object.freeze(["PENDING", "COMPLETED", "BLOCKED", "FAILED"]);
const EVALUATION_STATUSES = Object.freeze(["NOT_EVALUATED", "PASS", "FAIL", "REVIEW_REQUIRED"]);
const PRESERVATION_REGION_STATUSES = Object.freeze(["AVAILABLE", "REQUIRES_AUTHORING", "MISSING"]);

function validateProductionCharacterPreservationRequest(request) {
  const c = createCollector();
  if (!requireObject(c, request, "request")) return c.result();
  requireString(c, request.contractName, "request.contractName");
  c.require(request.contractName === "ProductionCharacterPreservationRequest", "request.contractName", "INVALID_CONTRACT", "request must be a ProductionCharacterPreservationRequest");
  for (const field of ["schemaVersion", "preservationRequestId", "characterId", "characterRole", "desiredPose", "desiredPlacement", "desiredScale", "desiredOrientation", "environmentLightingRelationship"]) requireString(c, request[field], `request.${field}`);
  requireObject(c, request.canonicalCharacterLock, "request.canonicalCharacterLock");
  c.require(request.canonicalCharacterLock?.contractName === "CanonicalCharacterLock", "request.canonicalCharacterLock", "CANONICAL_LOCK_REQUIRED", "a CanonicalCharacterLock is required");
  requireObject(c, request.targetSceneArtifact, "request.targetSceneArtifact");
  requireString(c, request.targetSceneArtifact?.artifactId, "request.targetSceneArtifact.artifactId");
  requireString(c, request.targetSceneArtifact?.repositoryRelativePath, "request.targetSceneArtifact.repositoryRelativePath");
  if (requireObject(c, request.preservationTarget, "request.preservationTarget")) {
    requireString(c, request.preservationTarget.entityId, "request.preservationTarget.entityId");
    requireString(c, request.preservationTarget.semanticRole, "request.preservationTarget.semanticRole");
    c.require(request.preservationTarget.entityId === request.characterId, "request.preservationTarget.entityId", "PRESERVATION_TARGET_MISMATCH", "preservation target must match characterId");
    c.require(request.preservationTarget.operation === "IDENTITY_PRESERVING_RECONSTRUCTION", "request.preservationTarget.operation", "INVALID_PRESERVATION_OPERATION", "preservation operation must be identity-preserving reconstruction");
  }
  if (requireObject(c, request.preservationRegion, "request.preservationRegion")) {
    c.require(request.preservationRegion.mode === "EXPLICIT_BINARY_MASK", "request.preservationRegion.mode", "EXPLICIT_MASK_REQUIRED", "character preservation requires an explicit binary mask");
    requireEnum(c, request.preservationRegion.status, PRESERVATION_REGION_STATUSES, "request.preservationRegion.status");
    requireBoolean(c, request.preservationRegion.sourceFrameAligned, "request.preservationRegion.sourceFrameAligned");
    c.require(request.preservationRegion.sourceFrameAligned === true, "request.preservationRegion.sourceFrameAligned", "SOURCE_ALIGNED_MASK_REQUIRED", "mask must align exactly with the source frame");
    requireBoolean(c, request.preservationRegion.protectsOcclusionBoundaries, "request.preservationRegion.protectsOcclusionBoundaries");
    c.require(request.preservationRegion.protectsOcclusionBoundaries === true, "request.preservationRegion.protectsOcclusionBoundaries", "OCCLUSION_BOUNDARY_PROTECTION_REQUIRED", "mask must protect learner, object, and contact occlusion boundaries");
    requireStringArray(c, request.preservationRegion.editableEntityIds, "request.preservationRegion.editableEntityIds");
    requireStringArray(c, request.preservationRegion.protectedEntityIds, "request.preservationRegion.protectedEntityIds");
    c.require(request.preservationRegion.editableEntityIds?.length === 1 && request.preservationRegion.editableEntityIds[0] === request.characterId, "request.preservationRegion.editableEntityIds", "ONLY_TARGET_CHARACTER_EDITABLE", "only the preservation target may be editable");
    if (request.preservationRegion.status === "AVAILABLE") {
      if (requireObject(c, request.preservationRegion.maskArtifact, "request.preservationRegion.maskArtifact")) {
        requireString(c, request.preservationRegion.maskArtifact.artifactId, "request.preservationRegion.maskArtifact.artifactId");
        requireString(c, request.preservationRegion.maskArtifact.repositoryRelativePath, "request.preservationRegion.maskArtifact.repositoryRelativePath");
        requirePositiveInteger(c, request.preservationRegion.maskArtifact.width, "request.preservationRegion.maskArtifact.width");
        requirePositiveInteger(c, request.preservationRegion.maskArtifact.height, "request.preservationRegion.maskArtifact.height");
      }
    }
  }
  requireString(c, request.desiredExpression, "request.desiredExpression");
  for (const field of ["interactionRelationships", "occlusionRequirements", "contactRelationships", "protectedSceneRegions"]) requireArray(c, request[field], `request.${field}`);
  requireNormalizedRectangle(c, request.editableCharacterRegion, "request.editableCharacterRegion");
  requireObject(c, request.continuityState, "request.continuityState");
  const continuity = validateSceneContinuityState(request.continuityState);
  continuity.errors.forEach((error) => c.add(`request.continuityState.${error.path}`, error.code, error.message));
  for (const field of ["preserveTeachingAction", "preserveLearner", "preserveRequiredObjects", "preserveEnvironment", "preserveCamera", "preserveComposition"]) {
    requireBoolean(c, request[field], `request.${field}`);
    c.require(request[field] === true, `request.${field}`, "PRESERVATION_REQUIRED", `${field} must be true`);
  }
  if (requireObject(c, request.outputRequirements, "request.outputRequirements")) {
    requirePositiveInteger(c, request.outputRequirements.width, "request.outputRequirements.width");
    requirePositiveInteger(c, request.outputRequirements.height, "request.outputRequirements.height");
    requireString(c, request.outputRequirements.mimeType, "request.outputRequirements.mimeType");
  }
  findForbiddenFieldPaths(request, ["provider", "providerid", "model", "modelname", "endpoint", "apikey", "prompt", "rawprompt"], "request").forEach((fieldPath) => c.add(fieldPath, "PROVIDER_CONTAMINATION", `${fieldPath} is forbidden in a provider-neutral preservation request`));
  return c.result();
}

function validateProductionCharacterPreservationResult(result) {
  const c = createCollector();
  if (!requireObject(c, result, "result")) return c.result();
  c.require(result.contractName === "ProductionCharacterPreservationResult", "result.contractName", "INVALID_CONTRACT", "result must be a ProductionCharacterPreservationResult");
  for (const field of ["schemaVersion", "preservationResultId", "preservationRequestId", "sourceSceneArtifactId", "canonicalCharacterLockId"]) requireString(c, result[field], `result.${field}`);
  requireEnum(c, result.status, PRESERVATION_STATUSES, "result.status");
  requireEnum(c, result.characterIdentityStatus, EVALUATION_STATUSES, "result.characterIdentityStatus");
  requireEnum(c, result.scenePreservationStatus, EVALUATION_STATUSES, "result.scenePreservationStatus");
  requireEnum(c, result.teachingActionPreservationStatus, EVALUATION_STATUSES, "result.teachingActionPreservationStatus");
  requireObject(c, result.continuityMetadata, "result.continuityMetadata");
  requireObject(c, result.technicalInspection, "result.technicalInspection");
  requireBoolean(c, result.requiresHumanReview, "result.requiresHumanReview");
  requireBoolean(c, result.publicationEligible, "result.publicationEligible");
  c.require(result.publicationEligible === false || (result.characterIdentityStatus === "PASS" && result.scenePreservationStatus === "PASS" && result.teachingActionPreservationStatus === "PASS"), "result.publicationEligible", "PUBLICATION_GATE_FAILED", "publication requires all semantic preservation checks to pass");
  if (result.status === "COMPLETED") c.require(result.characterIdentityStatus !== "PASS" || result.requiresHumanReview === false, "result.characterIdentityStatus", "PROVIDER_COMPLETION_NOT_IDENTITY_APPROVAL", "provider completion cannot itself imply identity approval");
  return c.result();
}

function propagatePreservationContinuity(request, result) {
  return {
    ...request.continuityState,
    preservationEvidence: {
      sourceSceneArtifactId: result.sourceSceneArtifactId,
      outputArtifactId: result.outputArtifact?.artifactId || null,
      canonicalCharacterLockId: result.canonicalCharacterLockId,
      characterIdentityStatus: result.characterIdentityStatus,
      scenePreservationStatus: result.scenePreservationStatus,
      teachingActionPreservationStatus: result.teachingActionPreservationStatus,
    },
  };
}

module.exports = { PRESERVATION_STATUSES, EVALUATION_STATUSES, PRESERVATION_REGION_STATUSES, validateProductionCharacterPreservationRequest, validateProductionCharacterPreservationResult, propagatePreservationContinuity };
