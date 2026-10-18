"use strict";

const fs = require("fs");
const path = require("path");
const { createStudioAssetRegistry } = require("../lib/yimma-studio/asset-registry");
const { createCharacterInteractionPrimitiveResolver } = require("../lib/yimma-character-engine");
const { buildCharacterPrimitivePlan, buildPrimitiveAwareCompositionPreflight, stableHash, evaluateCandidateGenerationGate } = require("../lib/native-production-frame-engine");

const PATHS = Object.freeze({
  request: "data/native-production-frame-engine/brush_hair_scene_03.v1.json",
  requirements: "data/native-production-frame-engine/scene_03_primitive_requirements_v1.json",
  sceneRequest: "data/production-scene-renderer/requests/production_scene_request_brush_hair_scene_3_primitive_v2.json",
  candidateRequest: "data/native-production-frame-engine/brush_hair_scene_03.v2.json",
  primitiveLineage: "data/character-interaction-primitives/learner_right_hand_grip_ready_near_head_object_free_v1.lineage.json",
  resolutionReport: "data/character-interaction-primitives/interaction_primitive_resolution_report_v2.json",
  primitivePlan: "data/native-production-frame-engine/scene_03_primitive_plan_v2.json",
  ownershipGraph: "data/native-production-frame-engine/scene_03_entity_ownership_graph_v3.json",
  preflight: "data/native-production-frame-engine/scene_03_composition_preflight_v3.json",
});

function readJson(root, relativePath) { return JSON.parse(fs.readFileSync(path.join(root, relativePath), "utf8")); }

function writeJson(root, relativePath, value) {
  const absolutePath = path.join(root, relativePath);
  fs.mkdirSync(path.dirname(absolutePath), { recursive: true });
  fs.writeFileSync(absolutePath, `${JSON.stringify(value, null, 2)}\n`);
}

function studioReference(asset, referenceRole) {
  return {
    contractName: "StudioResolvedReference",
    schemaVersion: "1.0.0",
    producer: "yimma_studio",
    assetId: asset.assetId,
    category: asset.category,
    semanticName: asset.semanticName,
    semanticMeaning: asset.semanticMeaning,
    version: asset.version,
    repositoryRelativePath: asset.path,
    detectedMimeType: "image/png",
    detectedFormat: asset.format,
    width: asset.width,
    height: asset.height,
    hasAlpha: asset.hasAlpha,
    hasTransparentPixels: asset.hasTransparentPixels,
    editoriallyApproved: asset.editoriallyApproved,
    technicallyUsable: asset.technicallyUsable,
    productionEligible: asset.productionEligible,
    preferred: asset.preferred,
    canonical: false,
    sha256: asset.sha256,
    tags: [...(asset.tags || [])],
    usage: [...(asset.usage || [])],
    referenceRole,
  };
}

function buildCandidateRequests(frameRequest, sourceSceneRequest, primitivePlan, studioRegistry) {
  const learner = primitivePlan.participants.find((entry) => entry.characterType === "LEARNER")?.selectedAsset;
  const yimma = primitivePlan.participants.find((entry) => entry.characterType === "YIMMA")?.selectedAsset;
  if (!learner || !yimma) return { sceneRequest: null, candidateRequest: null };
  const learnerAsset = studioRegistry.getAssetById(learner.assetId);
  const yimmaAsset = studioRegistry.getAssetById(yimma.assetId);
  const sceneRequest = JSON.parse(JSON.stringify(sourceSceneRequest));
  sceneRequest.sceneRenderRequestId = "production_scene_request_brush_hair_scene_3_primitive_v2";
  sceneRequest.requestRevision = 3;
  sceneRequest.yimma.requiredPoseSemantic = yimmaAsset.semanticName;
  sceneRequest.yimma.poseAssetId = yimmaAsset.assetId;
  sceneRequest.yimma.poseReference = studioReference(yimmaAsset, "yimma_pose");
  sceneRequest.learner.bodyPoseSemantic = learnerAsset.semanticName;
  sceneRequest.learner.bodyPoseReferences = [studioReference(learnerAsset, "learner_interaction_primitive")];
  sceneRequest.learner.handAction = "right_hand_available_for_external_object_attachment";
  sceneRequest.continuity.yimma.permittedPoseChanges = ["lesson-required object-free supportive pose"];
  sceneRequest.continuity.permittedChanges = ["reusable object-free character primitive changes", "teaching-object position"];

  const candidateRequest = JSON.parse(JSON.stringify(frameRequest));
  candidateRequest.executionId = "brush_hair_scene_03_native_candidate_v2";
  candidateRequest.output = "data/production-frames/brush_hair/scene_03/brush_hair_scene_03_native_candidate_v2.png";
  candidateRequest.contracts.sceneRequest = PATHS.sceneRequest;
  candidateRequest.layers.find((layer) => layer.entity === "learner").sourceAssetId = learnerAsset.assetId;
  candidateRequest.layers.find((layer) => layer.entity === "yimma").sourceAssetId = yimmaAsset.assetId;
  candidateRequest.layers.find((layer) => layer.entity === "yimma").transform = { trim: true, resizeHeight: 320, left: 60, top: 410 };
  candidateRequest.layers.find((layer) => layer.entity === "hairbrush").transform = { trim: true, resizeHeight: 135, rotateDegrees: -55, left: 540, top: 78 };
  candidateRequest.knownLimitations = [
    "Deterministic pixel tooling cannot prove semantic hand contact, bristle contact, grounding, lighting coherence, or visual teaching clarity.",
    "No approved occlusion masks or physically validated shadow geometry are available for this environment.",
  ];
  return { sceneRequest, candidateRequest };
}

function buildSprintArtifacts(root) {
  const frameRequest = readJson(root, PATHS.request);
  const requirements = readJson(root, PATHS.requirements);
  const primitiveLineage = readJson(root, PATHS.primitiveLineage);
  const contracts = Object.fromEntries(Object.entries(frameRequest.contracts)
    .filter(([, value]) => value.endsWith(".json"))
    .map(([key, value]) => [key, readJson(root, value)]));
  const studioRegistry = createStudioAssetRegistry({ projectRoot: root });
  const resolver = createCharacterInteractionPrimitiveResolver({ projectRoot: root, studioRegistry });
  const primitivePlan = buildCharacterPrimitivePlan({
    requirements: requirements.requirements,
    resolver,
    sceneRequest: contracts.sceneRequest,
    teachingAction: contracts.teachingAction,
  });
  const candidateRequests = buildCandidateRequests(frameRequest, contracts.sceneRequest, primitivePlan, studioRegistry);
  const activeSceneRequest = candidateRequests.sceneRequest || contracts.sceneRequest;
  const resolutionReportBase = {
    contractName: "InteractionPrimitiveResolutionReport",
    schemaVersion: "1.0.0",
    sceneId: activeSceneRequest.sceneId,
    registryAuditFields: ["semanticName", "aliases", "usage", "tags", "entityComposition", "productionEligible"],
    requiredCompositionType: "CHARACTER_ONLY",
    results: primitivePlan.resolutions,
    status: primitivePlan.status,
    blockerCodes: primitivePlan.blockerCodes,
    missingReusablePrimitives: primitivePlan.missingReusablePrimitives,
    executionActivity: primitivePlan.executionActivity,
  };
  const resolutionReport = { ...resolutionReportBase, reportSha256: stableHash(resolutionReportBase) };
  const preflight = buildPrimitiveAwareCompositionPreflight({
    frameRequest,
    sceneRequest: activeSceneRequest,
    teachingAction: contracts.teachingAction,
    motionPlan: contracts.motionPlan,
    characterLayer: contracts.yimmaCharacterLayer,
    primitivePlan,
    studioRegistry,
  });
  return { ...candidateRequests, primitiveLineage, resolutionReport, primitivePlan, ownershipGraph: preflight.ownershipGraph, preflight, candidateGate: evaluateCandidateGenerationGate(preflight) };
}

function hashes(artifacts) {
  return {
    primitiveLineage: stableHash(artifacts.primitiveLineage),
    sceneRequest: stableHash(artifacts.sceneRequest),
    candidateRequest: stableHash(artifacts.candidateRequest),
    resolutionReport: stableHash(artifacts.resolutionReport),
    primitivePlan: stableHash(artifacts.primitivePlan),
    ownershipGraph: stableHash(artifacts.ownershipGraph),
    preflight: stableHash(artifacts.preflight),
  };
}

function main() {
  const root = path.resolve(__dirname, "..");
  const first = buildSprintArtifacts(root);
  const second = buildSprintArtifacts(root);
  const firstHashes = hashes(first);
  const secondHashes = hashes(second);
  if (JSON.stringify(firstHashes) !== JSON.stringify(secondHashes)) throw new Error("INTERACTION_PRIMITIVE_ARTIFACTS_NOT_DETERMINISTIC");
  writeJson(root, PATHS.resolutionReport, first.resolutionReport);
  writeJson(root, PATHS.primitivePlan, first.primitivePlan);
  writeJson(root, PATHS.ownershipGraph, first.ownershipGraph);
  writeJson(root, PATHS.preflight, first.preflight);
  if (first.sceneRequest) writeJson(root, PATHS.sceneRequest, first.sceneRequest);
  if (first.candidateRequest) writeJson(root, PATHS.candidateRequest, first.candidateRequest);
  process.stdout.write(`${JSON.stringify({
    status: first.preflight.status,
    blockerCodes: first.preflight.blockerCodes,
    missingReusablePrimitives: first.primitivePlan.missingReusablePrimitives,
    candidateGenerationEligible: first.candidateGate.eligible,
    candidateGenerated: false,
    artifacts: PATHS,
    hashes: firstHashes,
    deterministic: true,
    executionActivity: first.preflight.executionActivity,
  }, null, 2)}\n`);
}

if (require.main === module) main();

module.exports = { PATHS, studioReference, buildCandidateRequests, buildSprintArtifacts, hashes };
