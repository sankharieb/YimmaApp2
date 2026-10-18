"use strict";

const crypto = require("crypto");
const { validateProductionSceneRenderRequest } = require("./productionSceneRequestValidation");
const { validateProductionSceneReferencePackage } = require("./productionSceneReferenceValidation");
const { stableStringify } = require("./productionSceneReferenceResolver");
const { buildProductionVisualDirection } = require("./productionVisualDirector");
const { buildCanonicalCharacterLock } = require("./canonicalCharacterLock");

const PRODUCTION_INTEGRATED_SCENE_CAPABILITY = "productionIntegratedSceneV1";
const PRODUCTION_SCENE_REQUIRED_CAPABILITIES = Object.freeze([
  PRODUCTION_INTEGRATED_SCENE_CAPABILITY,
  "integratedSceneGeneration",
  "referenceImageInput",
  "multipleReferenceImages",
  "identityConsistency",
  "characterConsistency",
  "actionControl",
  "continuityReference",
  "cinematicEducationalQuality",
]);

const DEFAULT_FORBIDDEN_VISUAL_OUTCOMES = Object.freeze([
  "poster or flashcard layout",
  "cutout or sticker collage appearance",
  "white asset boxes or black padding rectangles",
  "floating or disconnected objects",
  "disconnected or malformed anatomy",
  "duplicate teaching objects or environment fixtures",
  "unreadable teaching action",
  "unauthorized text in the image",
]);

function clone(value) {
  return JSON.parse(JSON.stringify(value));
}

function referenceDescriptor(reference, continuityId = null) {
  if (!reference) return null;
  return {
    referenceId: reference.assetId,
    referenceRole: ({
      canonical_identity: "YIMMA_CANONICAL_IDENTITY",
      yimma_pose: "YIMMA_POSE_GUIDANCE",
      generic_learner_identity: "LEARNER_CANONICAL_IDENTITY",
      learner_pose: "LEARNER_POSE_GUIDANCE",
      teaching_object: "OBJECT_APPEARANCE",
      environment: "ENVIRONMENT_GUIDANCE",
    })[reference.referenceRole] || reference.referenceRole,
    category: reference.category,
    semanticName: reference.semanticName,
    contentSha256: reference.sha256,
    detectedMimeType: reference.detectedMimeType,
    continuityId,
  };
}

function buildReferenceDescriptors(request, referencePackage) {
  const objectContinuity = new Map(request.objects.map((entry) => [entry.reference?.assetId || entry.assetId, entry.continuityId]));
  const descriptors = [
    referenceDescriptor(referencePackage.environment, request.continuity.environment.continuityId),
    ...referencePackage.yimma.canonicalReferences.map((entry) => referenceDescriptor(entry, request.continuity.yimma.continuityId)),
    referenceDescriptor(referencePackage.yimma.pose, request.continuity.yimma.continuityId),
    referenceDescriptor(referencePackage.yimma.expression, request.continuity.yimma.continuityId),
    ...referencePackage.yimma.materialReferences.map((entry) => referenceDescriptor(entry, request.continuity.yimma.continuityId)),
    ...referencePackage.learner.canonicalReferences.map((entry) => referenceDescriptor(entry, request.continuity.learner.continuityId)),
    ...referencePackage.learner.poseReferences.map((entry) => referenceDescriptor(entry, request.continuity.learner.continuityId)),
    ...referencePackage.objects.map((entry) => referenceDescriptor(entry, objectContinuity.get(entry.assetId) || null)),
    referenceDescriptor(referencePackage.companion, request.companion?.companionId || null),
  ].filter(Boolean);
  return descriptors.filter((entry, index) => descriptors.findIndex((candidate) => candidate.referenceId === entry.referenceId && candidate.referenceRole === entry.referenceRole) === index);
}

function buildRequiredEntities(request) {
  return [
    { entityId: "yimma", entityType: "YIMMA", continuityId: request.continuity.yimma.continuityId, required: true },
    { entityId: "learner", entityType: "LEARNER", continuityId: request.continuity.learner.continuityId, required: true },
    ...request.objects.filter((entry) => entry.required).map((entry) => ({
      entityId: entry.objectInstanceId,
      entityType: "OBJECT",
      continuityId: entry.continuityId,
      semanticName: entry.semanticName,
      required: true,
    })),
  ];
}

function buildLearnerContinuity(request) {
  const learner = request.continuity.learner;
  return {
    learnerContinuityId: learner.continuityId,
    representationStyle: request.learner.representationStyle,
    canonicalReferenceIds: [...request.learner.canonicalReferenceIds],
    poseReferenceIds: request.learner.bodyPoseReferences.map((entry) => entry.assetId),
    faceDefinition: learner.faceDefinition,
    hairDefinition: learner.hairDefinition,
    ageBand: learner.ageBand,
    bodyProportionDefinition: learner.bodyProportionDefinition,
    clothingDefinition: learner.clothingDefinition,
    clothingLock: clone(request.learner.clothingLock),
    dominantHand: learner.dominantHand,
  };
}

function buildProductionSceneExecutionRequest(request, referencePackage, options = {}) {
  const requestValidation = validateProductionSceneRenderRequest(request);
  if (!requestValidation.valid) {
    const error = new Error("Production scene request is invalid.");
    error.code = "PRODUCTION_SCENE_REQUEST_INVALID";
    error.validation = requestValidation;
    throw error;
  }
  if (request.resolutionState !== "RESOLVED") {
    const error = new Error("Production scene request must be RESOLVED before execution preparation.");
    error.code = "PRODUCTION_SCENE_REQUEST_UNRESOLVED";
    throw error;
  }
  const packageValidation = validateProductionSceneReferencePackage(referencePackage);
  if (!packageValidation.valid) {
    const error = new Error("Production scene reference package is invalid.");
    error.code = "PRODUCTION_SCENE_REFERENCE_PACKAGE_INVALID";
    error.validation = packageValidation;
    throw error;
  }
  if (referencePackage.sceneRenderRequestId !== request.sceneRenderRequestId) {
    const error = new Error("Reference package does not belong to the render request.");
    error.code = "PRODUCTION_SCENE_REFERENCE_PACKAGE_MISMATCH";
    throw error;
  }

  const body = {
    contractName: "ProductionSceneExecutionRequest",
    schemaVersion: "1.0.0",
    requestId: request.sceneRenderRequestId,
    referencePackageId: referencePackage.referencePackageId,
    missionId: request.missionId,
    lessonProductionId: request.lessonProductionId,
    sceneId: request.sceneId,
    sceneIndex: request.sceneIndex,
    sceneDescription: request.scene.compositionIntent,
    educationalIntent: clone(request.educationalIntent),
    visualDirection: buildProductionVisualDirection(request, referencePackage, {
      regenerationSpecification: options.regenerationSpecification || request.regeneration?.specification || null,
    }),
    teachingAction: clone(request.teachingAction),
    continuity: {
      continuityStateId: request.continuity.continuityStateId,
      sequenceRevision: request.continuity.sequenceRevision,
      environmentContinuityId: request.continuity.environment.continuityId,
      objectContinuityIds: request.continuity.objects.map((entry) => entry.continuityId),
      lockedRules: [...request.continuity.lockedRules],
      permittedChanges: [...request.continuity.permittedChanges],
      previousApprovedFrameReference: request.continuity.previousScene?.approvedFrameReference || null,
      previousSceneRenderResultId: request.continuity.previousScene?.sceneRenderResultId || null,
    },
    references: buildReferenceDescriptors(request, referencePackage),
    requiredEntities: buildRequiredEntities(request),
    requiredRelationships: clone(request.teachingAction.relationships),
    identityLock: buildCanonicalCharacterLock(request, referencePackage),
    learnerContinuity: buildLearnerContinuity(request),
    forbiddenVisualOutcomes: [...DEFAULT_FORBIDDEN_VISUAL_OUTCOMES, ...request.teachingAction.forbiddenStates],
    outputRequirements: {
      integratedSceneRequired: true,
      width: request.renderHints.width,
      height: request.renderHints.height,
      aspectRatio: request.renderHints.aspectRatio,
      mimeTypes: ["image/png", "image/webp"],
      safeArea: clone(request.renderHints.safeArea),
      captionSafeArea: clone(request.renderHints.reservedCaptionArea),
      humanReviewRequired: true,
      publishApproved: false,
    },
    capabilityRequirements: {
      capabilityId: PRODUCTION_INTEGRATED_SCENE_CAPABILITY,
      requiredCapabilities: [...PRODUCTION_SCENE_REQUIRED_CAPABILITIES],
      qualityTier: "PRODUCTION",
    },
    regeneration: request.regeneration ? clone(request.regeneration) : null,
  };
  if (options.yimmaCharacterLayer) {
    body.characterLayers = { yimma: clone(options.yimmaCharacterLayer) };
    body.characterStateAuthority = "YIMMA_CHARACTER_ENGINE";
  }
  const digest = crypto.createHash("sha256").update(stableStringify(body)).digest("hex");
  return {
    ...body,
    executionRequestId: `production_scene_execution_${digest.slice(0, 20)}`,
    preparedAt: options.now || new Date().toISOString(),
    specificationSha256: digest,
  };
}

module.exports = {
  PRODUCTION_INTEGRATED_SCENE_CAPABILITY,
  PRODUCTION_SCENE_REQUIRED_CAPABILITIES,
  DEFAULT_FORBIDDEN_VISUAL_OUTCOMES,
  buildProductionSceneExecutionRequest,
};
