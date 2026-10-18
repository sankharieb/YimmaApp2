"use strict";

const fs = require("fs");
const path = require("path");
const { createProductionCharacterPreservationAdapter } = require("../lib/production-scene-renderer/productionCharacterPreservationAdapter");
const { createLeonardoCharacterPreservationAdapter } = require("../lib/provider-adapters/leonardo/leonardoCharacterPreservationAdapter");

const SOURCE_RESULT_PATH = "data/production-scene-renderer/results/production_scene_result_2c851505d81279f74767.json";
const SOURCE_REQUEST_PATH = "data/production-scene-renderer/requests/production_scene_request_brush_hair_scene_3_identity_lock_regeneration_2.json";
const REFERENCE_PACKAGE_PATH = "data/production-scene-renderer/reference-packages/production_scene_request_brush_hair_scene_3_identity_lock_regeneration_2_references_49aa206f7c131695.json";
const CHARACTER_LOCK_PATH = "data/production-scene-renderer/character-locks/production_scene_request_brush_hair_scene_3_identity_lock_regeneration_2_yimma_lock.json";
const CAPABILITY_AUDIT_PATH = "data/provider-adapters/leonardo/leonardo_character_preservation_capability_audit_2026-08-08.json";
const PRESERVATION_REQUEST_PATH = "data/production-scene-renderer/character-preservation/requests/production_character_preservation_request_brush_hair_scene3_v1.json";
const TRANSLATION_ARTIFACT_PATH = "data/production-scene-renderer/character-preservation/translations/production_character_preservation_request_brush_hair_scene3_v1_leonardo_dry_run.json";

function readJson(projectRoot, repositoryRelativePath) {
  return JSON.parse(fs.readFileSync(path.resolve(projectRoot, repositoryRelativePath), "utf8"));
}

function writeJson(projectRoot, repositoryRelativePath, value) {
  const filePath = path.resolve(projectRoot, repositoryRelativePath);
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  fs.writeFileSync(filePath, `${JSON.stringify(value, null, 2)}\n`);
}

function assertArtifact(projectRoot, artifact, label) {
  const filePath = path.resolve(projectRoot, artifact.repositoryRelativePath);
  if (!fs.existsSync(filePath)) throw new Error(`${label} does not exist: ${artifact.repositoryRelativePath}`);
}

function buildScene3PreservationDryRun(options = {}) {
  const projectRoot = path.resolve(options.projectRoot || path.join(__dirname, ".."));
  const result = readJson(projectRoot, SOURCE_RESULT_PATH);
  const sourceRequest = readJson(projectRoot, SOURCE_REQUEST_PATH);
  const referencePackage = readJson(projectRoot, REFERENCE_PACKAGE_PATH);
  const canonicalCharacterLock = readJson(projectRoot, CHARACTER_LOCK_PATH);
  const canonicalReference = referencePackage.yimma.canonicalReferences.find((entry) => entry.assetId === canonicalCharacterLock.canonicalIdentityAssetId);
  const poseGuidance = referencePackage.yimma.pose;
  const sourceSceneArtifact = {
    artifactId: result.sceneRenderResultId,
    repositoryRelativePath: result.generatedAssetPath,
    sha256: result.sha256,
    width: result.width,
    height: result.height,
    mimeType: result.generatedAssetMimeType,
  };
  assertArtifact(projectRoot, sourceSceneArtifact, "Scene 3 source frame");
  assertArtifact(projectRoot, canonicalReference, "Canonical Yimma reference");
  assertArtifact(projectRoot, poseGuidance, "Yimma pose guidance");

  const request = {
    contractName: "ProductionCharacterPreservationRequest",
    schemaVersion: "1.0.0",
    preservationRequestId: "production_character_preservation_request_brush_hair_scene3_v1",
    characterId: "yimma",
    canonicalCharacterLock,
    targetSceneArtifact: sourceSceneArtifact,
    preservationTarget: { entityId: "yimma", semanticRole: "SUPPORTIVE_GUIDE", operation: "IDENTITY_PRESERVING_RECONSTRUCTION" },
    preservationRegion: {
      mode: "EXPLICIT_BINARY_MASK",
      status: "REQUIRES_AUTHORING",
      sourceFrameAligned: true,
      protectsOcclusionBoundaries: true,
      editableEntityIds: ["yimma"],
      protectedEntityIds: [
        "learner", "learner_face", "learner_hair", "learner_clothing", "learner_body", "learner_hand",
        "hairbrush", "brush_position", "brush_hair_contact", "bathroom", "camera", "framing", "lighting", "scene_composition",
      ],
      maskArtifact: null,
      authoringRequirement: "Create and human-review a 1024x768 white-on-black binary mask that exposes only Yimma and excludes learner/brush/contact overlap pixels.",
    },
    characterRole: "SUPPORTIVE_GUIDE",
    desiredPose: "supportive_brush_hair_instruction",
    desiredExpression: "calm_supportive",
    desiredPlacement: "learner_side_secondary",
    desiredScale: "secondary_to_learner",
    desiredOrientation: "toward_learner_action",
    interactionRelationships: sourceRequest.teachingAction?.relationships || [],
    occlusionRequirements: ["do not edit or occlude learner hand", "do not edit hairbrush", "do not change brush-to-hair contact"],
    environmentLightingRelationship: "match source bathroom lighting and shadows without changing the environment",
    contactRelationships: sourceRequest.teachingAction?.relationships || [],
    continuityState: sourceRequest.continuity,
    protectedSceneRegions: [
      { semanticRegion: "learner_and_teaching_action", policy: "PRESERVE_EXACTLY" },
      { semanticRegion: "bathroom_camera_lighting_composition", policy: "PRESERVE_EXACTLY" },
    ],
    editableCharacterRegion: { x: 0.62, y: 0.35, width: 0.33, height: 0.6 },
    preserveTeachingAction: true,
    preserveLearner: true,
    preserveRequiredObjects: true,
    preserveEnvironment: true,
    preserveCamera: true,
    preserveComposition: true,
    outputRequirements: { width: result.width, height: result.height, mimeType: result.generatedAssetMimeType },
  };

  let networkCalls = 0;
  const adapter = createLeonardoCharacterPreservationAdapter({
    allowNetwork: false,
    allowBillableGeneration: false,
    fetchImpl: async () => { networkCalls += 1; throw new Error("Network must not be called during dry-run."); },
  });
  const boundary = createProductionCharacterPreservationAdapter({ adapter, projectRoot });
  const prepared = boundary.prepare(request, { canonicalReference, poseGuidance });
  const artifact = {
    contractName: "ProductionCharacterPreservationDryRun",
    schemaVersion: "1.0.0",
    dryRunId: "brush_hair_scene3_leonardo_character_preservation_probe_v1",
    createdAt: "2026-08-08T00:00:00.000Z",
    sourceResultPath: SOURCE_RESULT_PATH,
    sourceResultId: result.sceneRenderResultId,
    sourceFrame: sourceSceneArtifact,
    canonicalReference: { assetId: canonicalReference.assetId, repositoryRelativePath: canonicalReference.repositoryRelativePath, sha256: canonicalReference.sha256 },
    poseGuidance: { assetId: poseGuidance.assetId, repositoryRelativePath: poseGuidance.repositoryRelativePath, sha256: poseGuidance.sha256, authority: "POSE_GUIDANCE_ONLY" },
    requestPath: PRESERVATION_REQUEST_PATH,
    providerCandidateStatus: prepared.capabilityProbe?.providerCandidateStatus || "BLOCKED",
    executionReady: prepared.ok,
    executionAuthorized: false,
    paidGenerationAuthorized: false,
    networkRequestOccurred: networkCalls > 0,
    imageGenerated: false,
    videoGenerated: false,
    result: null,
    blockers: [...new Set((prepared.diagnostics || []).map((entry) => entry.code).filter(Boolean))],
    sanitizedTranslation: prepared.translation,
  };
  const serialized = JSON.stringify(artifact);
  if (/(api.?key|authorization|bearer\s|credential|secret|token)/i.test(serialized)) throw new Error("Sanitized translation contains a secret-bearing field or value.");
  if (options.persist !== false) {
    writeJson(projectRoot, CAPABILITY_AUDIT_PATH, prepared.capabilityProbe);
    writeJson(projectRoot, PRESERVATION_REQUEST_PATH, request);
    writeJson(projectRoot, TRANSLATION_ARTIFACT_PATH, artifact);
  }
  return { projectRoot, request, prepared, artifact, paths: { capabilityAudit: CAPABILITY_AUDIT_PATH, preservationRequest: PRESERVATION_REQUEST_PATH, translationArtifact: TRANSLATION_ARTIFACT_PATH } };
}

if (require.main === module) {
  try {
    const result = buildScene3PreservationDryRun();
    console.log(JSON.stringify({
      status: result.artifact.providerCandidateStatus,
      executionReady: result.artifact.executionReady,
      networkRequestOccurred: result.artifact.networkRequestOccurred,
      paidGenerationOccurred: false,
      translationArtifactPath: result.paths.translationArtifact,
      capabilityAuditPath: result.paths.capabilityAudit,
      blockers: result.artifact.blockers,
    }, null, 2));
  } catch (error) {
    console.error(error instanceof Error ? error.stack || error.message : error);
    process.exit(1);
  }
}

module.exports = { buildScene3PreservationDryRun, SOURCE_RESULT_PATH, CAPABILITY_AUDIT_PATH, PRESERVATION_REQUEST_PATH, TRANSLATION_ARTIFACT_PATH };
