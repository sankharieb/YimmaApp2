"use strict";

const REQUIRED_PROTECTED_ENTITIES = Object.freeze([
  "learner", "learner_face", "learner_hair", "learner_clothing", "learner_body", "learner_hand",
  "hairbrush", "brush_position", "brush_hair_contact", "bathroom", "camera", "framing", "lighting", "scene_composition",
]);

function sanitize(value) {
  if (Array.isArray(value)) return value.map(sanitize);
  if (!value || typeof value !== "object") return value;
  return Object.fromEntries(Object.entries(value)
    .filter(([key]) => !/(api.?key|authorization|credential|secret|token)/i.test(key))
    .map(([key, child]) => [key, sanitize(child)]));
}

function translateLeonardoCharacterPreservationRequest(request, context = {}) {
  const blockers = [...(context.capabilityProbe?.blockers || [])];
  const lock = request.canonicalCharacterLock;
  if (lock.identityAuthority !== "PRIMARY" || lock.canonicalIdentityReference?.role !== "YIMMA_CANONICAL_IDENTITY") blockers.push("LEONARDO_CANONICAL_IDENTITY_AUTHORITY_INVALID");
  if (lock.poseAuthority !== "POSE_GUIDANCE_ONLY" || lock.poseGuidanceReference?.role !== "YIMMA_POSE_GUIDANCE") blockers.push("LEONARDO_POSE_AUTHORITY_INVALID");
  const protectedEntities = request.preservationRegion?.protectedEntityIds || [];
  const missingProtections = REQUIRED_PROTECTED_ENTITIES.filter((entityId) => !protectedEntities.includes(entityId));
  if (missingProtections.length > 0) blockers.push("LEONARDO_PROTECTED_SCENE_ENTITIES_INCOMPLETE");
  if (request.preservationRegion?.status !== "AVAILABLE" || !request.preservationRegion?.maskArtifact) blockers.push("PRODUCTION_CHARACTER_PRESERVATION_MASK_NOT_AVAILABLE");
  if (!context.canonicalReference?.repositoryRelativePath || context.canonicalReference.assetId !== lock.canonicalIdentityAssetId) blockers.push("LEONARDO_CANONICAL_REFERENCE_NOT_RESOLVED");
  if (!context.poseGuidance?.repositoryRelativePath || context.poseGuidance.assetId !== lock.poseGuidanceReference.assetId) blockers.push("LEONARDO_POSE_REFERENCE_NOT_RESOLVED");

  const uniqueBlockers = [...new Set(blockers)];
  return sanitize({
    contractName: "LeonardoCharacterPreservationTranslation",
    schemaVersion: "1.0.0",
    translationId: `${request.preservationRequestId}_leonardo_translation_v1`,
    providerAdapterId: "leonardo_character_preservation_adapter_v1",
    executionMode: "CAPABILITY_PROBE_ONLY",
    executionReady: false,
    mustNotSubmit: true,
    sourceScene: {
      role: "SOURCE_SCENE",
      authority: "PRESERVE_COMPOSITION",
      artifactId: request.targetSceneArtifact.artifactId,
      repositoryRelativePath: request.targetSceneArtifact.repositoryRelativePath,
      sha256: request.targetSceneArtifact.sha256 || null,
    },
    canonicalIdentity: {
      role: "CANONICAL_YIMMA_IDENTITY",
      authority: "PRIMARY",
      requestedStrength: "HIGH",
      assetId: lock.canonicalIdentityAssetId,
      repositoryRelativePath: context.canonicalReference?.repositoryRelativePath || null,
      sha256: lock.canonicalIdentityReference.contentSha256,
      protectedTraits: [...lock.protectedTraits],
      forbiddenIdentityChanges: [...lock.forbiddenIdentityChanges],
    },
    poseGuidance: {
      role: "YIMMA_POSE_GUIDANCE",
      authority: "POSE_GUIDANCE_ONLY",
      assetId: lock.poseGuidanceReference.assetId,
      repositoryRelativePath: context.poseGuidance?.repositoryRelativePath || null,
      sha256: lock.poseGuidanceReference.contentSha256,
    },
    editRegion: {
      mode: request.preservationRegion.mode,
      status: request.preservationRegion.status,
      editableEntityIds: [...request.preservationRegion.editableEntityIds],
      maskArtifact: request.preservationRegion.maskArtifact || null,
      whiteMeans: "EDIT_YIMMA_ONLY",
      blackMeans: "PRESERVE_SOURCE_FRAME",
      alphaSemantics: "NOT_ASSUMED",
      sourceFrameAligned: request.preservationRegion.sourceFrameAligned,
      protectsOcclusionBoundaries: request.preservationRegion.protectsOcclusionBoundaries,
    },
    protectedScene: {
      learner: protectedEntities.filter((id) => id.startsWith("learner")),
      hairbrushAndContact: protectedEntities.filter((id) => id.includes("brush") || id.includes("contact")),
      environmentAndComposition: protectedEntities.filter((id) => ["bathroom", "camera", "framing", "lighting", "scene_composition"].includes(id)),
      missingProtections,
      preserveTeachingAction: request.preserveTeachingAction,
      preserveLearner: request.preserveLearner,
      preserveRequiredObjects: request.preserveRequiredObjects,
      preserveEnvironment: request.preserveEnvironment,
      preserveCamera: request.preserveCamera,
      preserveComposition: request.preserveComposition,
    },
    documentedProviderOperations: {
      uploadRoles: ["SOURCE_SCENE", "CANONICAL_YIMMA_IDENTITY", "YIMMA_POSE_GUIDANCE", "YIMMA_BINARY_EDIT_MASK"],
      generationEndpoint: "POST /generations",
      sourceBinding: "canvasInitId",
      maskBinding: "canvasMaskId",
      maskRequestType: "INPAINT",
      characterReferenceControl: { strengthType: "High", modelSpecificPreprocessorId: "UNRESOLVED" },
      poseControl: { modelSpecificPreprocessorId: "UNRESOLVED" },
      output: { width: request.outputRequirements.width, height: request.outputRequirements.height, num_images: 1 },
      generationRequest: null,
      generationRequestReason: "No legal documented single-request combination exists for Canvas mask + Character Reference + pose guidance.",
    },
    capabilityEvidence: context.capabilityProbe || null,
    blockers: uniqueBlockers,
  });
}

module.exports = { REQUIRED_PROTECTED_ENTITIES, sanitize, translateLeonardoCharacterPreservationRequest };
