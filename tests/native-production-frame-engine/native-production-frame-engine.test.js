"use strict";

const assert = require("assert");
const fs = require("fs");
const path = require("path");
const sharp = require("sharp");
const {
  ENGINE_VERSION,
  IDENTITY_STATUSES,
  sha256File,
  hashContract,
  validateEnvironmentMetadata,
  sourceReferences,
  placementInsideSafeRegion,
} = require("../../lib/native-production-frame-engine");

async function runNativeProductionFrameEngineTests() {
  const root = path.resolve(__dirname, "../..");
  const read = (file) => JSON.parse(fs.readFileSync(path.join(root, file), "utf8"));
  const request = read("data/native-production-frame-engine/brush_hair_scene_03.v1.json");
  const sceneRequest = read(request.contracts.sceneRequest);
  const teachingAction = read(request.contracts.teachingAction);
  const metadata = read(request.environmentMetadata);
  const references = sourceReferences(sceneRequest);
  let assertions = 0;
  const check = (condition, message) => { assert.ok(condition, message); assertions += 1; };

  check(ENGINE_VERSION === "1.0.0", "engine version");
  check(IDENTITY_STATUSES.length === 4, "identity statuses are structural");
  check(!IDENTITY_STATUSES.some((item) => typeof item === "number"), "no numeric identity score");
  check(request.sceneIndex === 3, "Scene 3 only");
  check(request.layers.filter((item) => item.render !== false).length === 4, "four rendered entities");
  check(request.layers.some((item) => item.entity === "learner"), "learner is first class");
  check(request.layers.some((item) => item.entity === "hairbrush"), "hairbrush is separate");
  check(request.layers.some((item) => item.entity === "yimma"), "Yimma is separate");
  check(request.layers.some((item) => item.entity === "environment"), "environment is separate");
  check(request.layers.some((item) => item.entity === "ground_contact_shadows" && item.render === false), "no invented shadow");
  check(request.relationships.every((item) => item.visualStatus === "REQUIRES_HUMAN_REVIEW"), "semantic visuals stay human review");
  check(teachingAction.actor.participantId === "learner", "learner owns action");
  check(teachingAction.objectRelationships[0].actorParticipantId === "learner", "learner holds object");
  check(teachingAction.contactRelationships[0].sourceObjectId === "hairbrush", "brush is contact source");
  check(teachingAction.contactRelationships[0].targetParticipantId === "learner", "learner is contact target");
  check(teachingAction.contactRelationships[0].targetRegion === "hair", "hair target retained");
  check(teachingAction.contactRelationships[0].startSpatialIntent === "top_of_hair", "top-of-hair retained");
  validateEnvironmentMetadata(metadata, references.environment); assertions += 1;
  check(metadata.authorship === "HUMAN_AUTHORED", "metadata is explicitly authored");
  check(metadata.groundingEvidence.status === "REQUIRES_HUMAN_REVIEW", "grounding not fabricated");
  check(metadata.groundingEvidence.approvedShadowGeometry === null, "no arbitrary shadow geometry");
  for (const reference of Object.values(references)) {
    check(sha256File(path.join(root, reference.repositoryRelativePath)) === reference.sha256, `${reference.assetId} hash`);
    check(reference.productionEligible === true, `${reference.assetId} production eligible`);
  }
  check(hashContract(teachingAction).length === 64, "contract hashing");
  check(placementInsideSafeRegion({ left: 50, top: 50, width: 100, height: 100 }, metadata.safeCharacterRegion), "bounded placement true");
  check(!placementInsideSafeRegion({ left: -1, top: 50, width: 100, height: 100 }, metadata.safeCharacterRegion), "bounded placement false");

  const engineSource = fs.readFileSync(path.join(root, "lib/native-production-frame-engine/nativeProductionFrameEngine.js"), "utf8");
  check(!engineSource.includes("sceneCompositor"), "no legacy compositor dependency");
  check(!engineSource.includes("identityReport.score"), "no identity score");
  check(!engineSource.includes("analyzeEnvironment"), "no fake environment analysis");
  check(!engineSource.includes("verifyYimmaIdentity"), "no fake identity analysis");
  check(!engineSource.includes("prepareContactVisualization"), "no contact overlay helper");

  const outputPath = path.join(root, request.output);
  const manifestPath = outputPath.replace(/\.png$/, ".manifest.json");
  const qualityPath = outputPath.replace(/\.png$/, ".quality.json");
  check(fs.existsSync(outputPath), "candidate exists");
  check(fs.existsSync(manifestPath), "lineage manifest exists");
  check(fs.existsSync(qualityPath), "quality report exists");
  const outputMetadata = await sharp(outputPath).metadata();
  check(outputMetadata.format === "png", "candidate PNG");
  check(outputMetadata.width === 1024, "candidate width");
  check(outputMetadata.height === 768, "candidate height");
  const manifest = JSON.parse(fs.readFileSync(manifestPath, "utf8"));
  check(manifest.outputSha256 === sha256File(outputPath), "candidate hash lineage");
  check(manifest.frameStatus === "CANDIDATE_CREATED", "candidate status");
  check(manifest.humanReviewStatus === "REQUIRED", "human review required");
  check(manifest.approvalState === "PENDING", "approval pending");
  check(manifest.animationSourceEligible === false, "animation disabled");
  check(manifest.qualityReport.identityEvidence.status === "TRANSFORMED_SOURCE_ASSET", "identity status truthful");
  check(manifest.qualityReport.identityEvidence.identitySourcePreserved === true, "identity source preserved");
  check(manifest.qualityReport.externalActivity.networkCalls === 0, "network calls zero");
  check(manifest.qualityReport.externalActivity.providerCalls === 0, "provider calls zero");
  check(manifest.qualityReport.externalActivity.externalModelCalls === 0, "external model calls zero");
  check(manifest.qualityReport.externalActivity.imageGenerationCalls === 0, "image generation calls zero");
  check(manifest.qualityReport.externalActivity.videoGenerationCalls === 0, "video generation calls zero");
  check(manifest.qualityReport.contactCompositionStatus === "REQUIRES_HUMAN_REVIEW", "contact is not auto-passed");
  check(manifest.qualityReport.groundingStatus === "REQUIRES_HUMAN_REVIEW", "grounding is not auto-passed");

  return { assertionCount: assertions };
}

module.exports = { runNativeProductionFrameEngineTests };
