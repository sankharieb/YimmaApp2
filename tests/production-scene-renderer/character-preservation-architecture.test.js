"use strict";

const assert = require("assert");
const fs = require("fs");
const path = require("path");
const { createStudioAssetRegistry } = require("../../lib/yimma-studio/asset-registry");
const { PROVIDER_MANAGER_CAPABILITY_IDS } = require("../../lib/provider-manager/types");
const { auditCurrentProviderSystem } = require("../../lib/provider-manager/providerCapabilityAudit");
const {
  buildBrushHairScene3ProductionRequest,
  createProductionSceneReferenceResolver,
  evaluateApprovedProductionFrame,
  propagatePreservationContinuity,
  validateProductionCharacterPreservationRequest,
  validateProductionCharacterPreservationResult,
  validateProductionSceneAnimationRequest,
} = require("../../lib/production-scene-renderer");

function clone(value) { return JSON.parse(JSON.stringify(value)); }

function runCharacterPreservationArchitectureTests() {
  const projectRoot = path.resolve(__dirname, "..", "..");
  const assetRegistry = createStudioAssetRegistry({ projectRoot });
  const draft = buildBrushHairScene3ProductionRequest({ createdAt: "2026-08-08T00:00:00.000Z" });
  const resolution = createProductionSceneReferenceResolver({ projectRoot, assetRegistry, now: "2026-08-08T00:00:01.000Z" }).resolveProductionSceneReferences(draft, { now: "2026-08-08T00:00:01.000Z" });
  assert.strictEqual(resolution.ok, true);
  const lock = require("../../lib/production-scene-renderer/canonicalCharacterLock").buildCanonicalCharacterLock(resolution.resolvedRequest, resolution.referencePackage);
  const request = {
    contractName: "ProductionCharacterPreservationRequest",
    schemaVersion: "1.0.0",
    preservationRequestId: "preservation_request_scene3_yimma_v1",
    characterId: "yimma",
    canonicalCharacterLock: lock,
    targetSceneArtifact: { artifactId: "scene3_base_frame", repositoryRelativePath: "data/production-scene-renderer/media/scene3-base.png" },
    preservationTarget: { entityId: "yimma", semanticRole: "SUPPORTIVE_GUIDE", operation: "IDENTITY_PRESERVING_RECONSTRUCTION" },
    preservationRegion: {
      mode: "EXPLICIT_BINARY_MASK",
      status: "REQUIRES_AUTHORING",
      sourceFrameAligned: true,
      protectsOcclusionBoundaries: true,
      editableEntityIds: ["yimma"],
      protectedEntityIds: ["learner", "hairbrush", "brush_hair_contact", "bathroom", "camera", "scene_composition"],
      maskArtifact: null,
    },
    characterRole: "SUPPORTIVE_GUIDE",
    desiredPose: "supportive_brush_hair_instruction",
    desiredExpression: "calm_supportive",
    desiredPlacement: "learner_side_secondary",
    desiredScale: "secondary_to_learner",
    desiredOrientation: "toward_learner_action",
    interactionRelationships: [],
    occlusionRequirements: ["do not occlude learner hand brush or hair contact"],
    environmentLightingRelationship: "match source scene lighting and shadows",
    contactRelationships: [],
    continuityState: resolution.resolvedRequest.continuity,
    protectedSceneRegions: [{ semanticRegion: "learner_and_teaching_action", policy: "PRESERVE_EXACTLY" }],
    editableCharacterRegion: { x: 0.62, y: 0.35, width: 0.33, height: 0.6 },
    preserveTeachingAction: true,
    preserveLearner: true,
    preserveRequiredObjects: true,
    preserveEnvironment: true,
    preserveCamera: true,
    preserveComposition: true,
    outputRequirements: { width: 1024, height: 768, mimeType: "image/png" },
  };
  assert.strictEqual(validateProductionCharacterPreservationRequest(request).valid, true);
  [
    "canonicalCharacterLock",
    "preserveTeachingAction",
    "preserveLearner",
    "preserveRequiredObjects",
    "preserveEnvironment",
    "preserveCamera",
    "preserveComposition",
  ].forEach((field) => {
    const invalid = clone(request);
    if (field === "canonicalCharacterLock") invalid[field] = null;
    else invalid[field] = false;
    assert.strictEqual(validateProductionCharacterPreservationRequest(invalid).valid, false, field);
  });
  const contaminated = clone(request);
  contaminated.modelName = "vendor_model";
  assert.strictEqual(validateProductionCharacterPreservationRequest(contaminated).valid, false);

  const result = {
    contractName: "ProductionCharacterPreservationResult",
    schemaVersion: "1.0.0",
    preservationResultId: "preservation_result_scene3_yimma_v1",
    preservationRequestId: request.preservationRequestId,
    sourceSceneArtifactId: request.targetSceneArtifact.artifactId,
    canonicalCharacterLockId: "production_scene_request_scene3_yimma_lock",
    status: "COMPLETED",
    outputArtifact: { artifactId: "preserved_scene3", repositoryRelativePath: "data/production-scene-renderer/media/preserved-scene3.png" },
    characterIdentityStatus: "NOT_EVALUATED",
    scenePreservationStatus: "NOT_EVALUATED",
    teachingActionPreservationStatus: "NOT_EVALUATED",
    continuityMetadata: lock.continuityMetadata,
    technicalInspection: { passed: true },
    requiresHumanReview: true,
    publicationEligible: false,
  };
  assert.strictEqual(validateProductionCharacterPreservationResult(result).valid, true);
  assert.strictEqual(result.characterIdentityStatus, "NOT_EVALUATED");
  const continuity = propagatePreservationContinuity(request, result);
  assert.strictEqual(continuity.preservationEvidence.canonicalCharacterLockId, result.canonicalCharacterLockId);

  const blockedFrame = evaluateApprovedProductionFrame({ frameArtifactId: result.outputArtifact.artifactId, approvals: { technicalInspection: "PASS" } });
  assert.strictEqual(blockedFrame.animationSourceEligible, false);
  assert(blockedFrame.blockers.includes("yimmaIdentity"));
  const approvedFrame = evaluateApprovedProductionFrame({ frameArtifactId: result.outputArtifact.artifactId, approvals: Object.fromEntries(["technicalInspection", "humanVisualReview", "yimmaIdentity", "learnerIdentity", "teachingAction", "requiredContact", "sceneIntegration"].map((key) => [key, "PASS"])) });
  assert.strictEqual(approvedFrame.animationSourceEligible, true);
  const animationRequest = {
    contractName: "ProductionSceneAnimationRequest",
    schemaVersion: "1.0.0",
    animationRequestId: "animation_scene3_v1",
    approvedFrameArtifact: approvedFrame,
    sceneId: "brush_hair_demonstrate_starting_position",
    durationMs: 3200,
    motionIntent: "CONTACT_HOLD",
    characterMotions: [{ characterId: "yimma", motion: "subtle_supportive_idle" }],
    objectMotions: [],
    cameraMotion: "LOCKED_EDUCATIONAL_FRAME",
    contactConstraints: ["hairbrush bristles remain at top of hair"],
    identityLocks: [lock],
    continuityState: continuity,
    firstFrameConditioning: true,
    optionalLastFrameTarget: null,
    narrationWindow: { startMs: 300, endMs: 2900 },
    transitionIntent: "CONTINUITY_PRESERVING_CUT",
    outputRequirements: { container: "video/mp4", width: 1024, height: 768 },
  };
  assert.strictEqual(validateProductionSceneAnimationRequest(animationRequest).valid, true);
  const blockedAnimation = clone(animationRequest);
  blockedAnimation.approvedFrameArtifact = blockedFrame;
  assert.strictEqual(validateProductionSceneAnimationRequest(blockedAnimation).valid, false);

  ["characterReference", "strongCharacterConsistency", "subjectSpecificEdit", "maskedImageEdit", "regionEdit", "identityConditioning", "poseConditioning", "referenceStrengthControl", "compositionPreservation", "imageToVideo", "characterConsistentVideo", "firstFrameConditioning", "lastFrameConditioning", "motionControl"].forEach((capability) => assert(PROVIDER_MANAGER_CAPABILITY_IDS.includes(capability)));
  const audit = auditCurrentProviderSystem();
  assert.strictEqual(audit.productionIntegratedSceneAdapter.integratedSceneGeneration, "IMPLEMENTED_TODAY");
  assert.strictEqual(audit.productionIntegratedSceneAdapter.maskedImageEdit, "ARCHITECTURALLY_POSSIBLE_NOT_IMPLEMENTED");
  assert.strictEqual(audit.videoProfile.status, "PROFILE_ONLY_NO_EXECUTABLE_ADAPTER");

  const neutralSources = ["productionCharacterPreservation.js", "approvedProductionFrame.js", "productionSceneAnimation.js"].map((name) => fs.readFileSync(path.join(projectRoot, "lib", "production-scene-renderer", name), "utf8")).join("\n").toLowerCase();
  ["openai", "leonardo", "runway", "kling", "luma", "scenecompositor", "sharp"].forEach((term) => assert.strictEqual(neutralSources.includes(term), false, term));
  assert.strictEqual(neutralSources.includes("fetch("), false);
  assert.strictEqual(neutralSources.includes("generatevideo"), false);
}

module.exports = { runCharacterPreservationArchitectureTests };
