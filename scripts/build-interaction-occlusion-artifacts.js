"use strict";

const fs = require("fs");
const path = require("path");
const { prepareInteractionOcclusion, stableHash } = require("../lib/native-production-frame-engine");
const { buildSemanticGeometryArtifacts } = require("./build-semantic-geometry-artifacts");

const PATHS = Object.freeze({
  metadataLibrary: "data/native-production-frame-engine/interaction-occlusion-metadata.v1.json",
  candidateRequest: "data/native-production-frame-engine/brush_hair_scene_03.v4.json",
  occlusionPreflight: "data/native-production-frame-engine/scene_03_interaction_occlusion_preflight_v1.json",
});

function readJson(root, relativePath) { return JSON.parse(fs.readFileSync(path.join(root, relativePath), "utf8")); }
function writeJson(root, relativePath, value) {
  const absolutePath = path.join(root, relativePath);
  fs.mkdirSync(path.dirname(absolutePath), { recursive: true });
  fs.writeFileSync(absolutePath, `${JSON.stringify(value, null, 2)}\n`);
}

function buildInteractionOcclusionArtifacts(root) {
  const geometry = buildSemanticGeometryArtifacts(root);
  const request = JSON.parse(JSON.stringify(geometry.request));
  request.executionId = "brush_hair_scene_03_native_candidate_v4";
  request.output = "data/production-frames/brush_hair/scene_03/brush_hair_scene_03_native_candidate_v4.png";
  request.interactionOcclusion = {
    contractName: "InteractionOcclusionExecutionPolicy",
    schemaVersion: "1.0.0",
    metadataLibrary: PATHS.metadataLibrary,
    minimumVisibleFraction: 0.35,
    sourcePixelPolicy: "REUSE_SOURCE_PIXELS_ONLY",
    syntheticAnatomyAllowed: false,
  };
  request.knownLimitations = [
    "Candidate generation is prohibited unless approved source pixels support truthful front/back interaction decomposition.",
    "Semantic geometry passing does not establish visually believable holding or gripping.",
  ];
  const sceneRequest = readJson(root, request.contracts.sceneRequest);
  const teachingAction = readJson(root, request.contracts.teachingAction);
  const occlusionPreflight = prepareInteractionOcclusion({ root, frameRequest: request, sceneRequest, teachingAction, geometryPreflight: geometry.geometryPreflight });
  request.interactionOcclusionPreparationSha256 = occlusionPreflight.occlusionPreflightSha256;
  return { request, geometryPreflight: geometry.geometryPreflight, occlusionPreflight };
}

function artifactHashes(artifacts) { return { request: stableHash(artifacts.request), geometryPreflight: stableHash(artifacts.geometryPreflight), occlusionPreflight: stableHash(artifacts.occlusionPreflight) }; }
function writeInteractionOcclusionArtifacts(root, artifacts) { writeJson(root, PATHS.candidateRequest, artifacts.request); writeJson(root, PATHS.occlusionPreflight, artifacts.occlusionPreflight); }

function main() {
  const root = path.resolve(__dirname, "..");
  const first = buildInteractionOcclusionArtifacts(root);
  const second = buildInteractionOcclusionArtifacts(root);
  const firstHashes = artifactHashes(first);
  const secondHashes = artifactHashes(second);
  if (JSON.stringify(firstHashes) !== JSON.stringify(secondHashes)) throw new Error("INTERACTION_OCCLUSION_PREPARATION_NOT_DETERMINISTIC");
  writeInteractionOcclusionArtifacts(root, first);
  process.stdout.write(`${JSON.stringify({ status: first.occlusionPreflight.status, compositionEligible: first.occlusionPreflight.compositionEligible, blockerCodes: first.occlusionPreflight.blockerCodes, candidateGenerated: false, paths: PATHS, hashes: firstHashes, deterministic: true, executionActivity: first.occlusionPreflight.executionActivity }, null, 2)}\n`);
}

if (require.main === module) main();
module.exports = { PATHS, buildInteractionOcclusionArtifacts, artifactHashes, writeInteractionOcclusionArtifacts };
