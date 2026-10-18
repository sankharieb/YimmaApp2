"use strict";

const fs = require("fs");
const path = require("path");
const { prepareSemanticGeometry, stableHash } = require("../lib/native-production-frame-engine");
const { buildSprintArtifacts } = require("./build-character-interaction-primitive-artifacts");

const PATHS = Object.freeze({
  metadataLibrary: "data/native-production-frame-engine/semantic-spatial-metadata.v1.json",
  candidateRequest: "data/native-production-frame-engine/brush_hair_scene_03.v3.json",
  geometryPreflight: "data/native-production-frame-engine/scene_03_semantic_geometry_preflight_v1.json",
});

function readJson(root, relativePath) { return JSON.parse(fs.readFileSync(path.join(root, relativePath), "utf8")); }
function writeJson(root, relativePath, value) {
  const absolutePath = path.join(root, relativePath);
  fs.mkdirSync(path.dirname(absolutePath), { recursive: true });
  fs.writeFileSync(absolutePath, `${JSON.stringify(value, null, 2)}\n`);
}

function buildSemanticGeometryArtifacts(root) {
  const prior = buildSprintArtifacts(root);
  const request = JSON.parse(JSON.stringify(prior.candidateRequest));
  request.executionId = "brush_hair_scene_03_native_candidate_v3";
  request.output = "data/production-frames/brush_hair/scene_03/brush_hair_scene_03_native_candidate_v3.png";
  request.semanticGeometry = {
    contractName: "SemanticGeometryExecutionPolicy",
    schemaVersion: "1.0.0",
    metadataLibrary: PATHS.metadataLibrary,
    tolerances: { attachmentPx: 3, contactPx: 4 },
    allowedTransformPolicy: { uniformScale: true, rotation: true, translation: true, minScale: 0.1, maxScale: 0.4, maxAbsRotationDegrees: 90 },
  };
  request.knownLimitations = [
    "Flat source layers cannot reconstruct finger occlusion; natural-looking grip remains a required human judgment.",
    "Machine geometry proves anchor alignment, not educational clarity or production visual quality.",
  ];
  const contracts = Object.fromEntries(Object.entries(request.contracts)
    .filter(([, value]) => value.endsWith(".json"))
    .map(([key, value]) => [key, readJson(root, value)]));
  const geometryPreflight = prepareSemanticGeometry({ root, frameRequest: request, sceneRequest: contracts.sceneRequest, teachingAction: contracts.teachingAction, basePreflight: prior.preflight });
  const solved = geometryPreflight.solutions.find((solution) => solution.objectEntityId === contracts.teachingAction.primaryObjectId);
  if (solved?.status === "READY") request.layers.find((layer) => layer.entity === solved.objectEntityId).transform = solved.transform;
  request.semanticGeometryPreparationSha256 = geometryPreflight.semanticGeometrySha256;
  return { request, geometryPreflight, basePreflight: prior.preflight };
}

function artifactHashes(artifacts) { return { request: stableHash(artifacts.request), geometryPreflight: stableHash(artifacts.geometryPreflight) }; }

function writeSemanticGeometryArtifacts(root, artifacts) {
  writeJson(root, PATHS.candidateRequest, artifacts.request);
  writeJson(root, PATHS.geometryPreflight, artifacts.geometryPreflight);
}

function main() {
  const root = path.resolve(__dirname, "..");
  const first = buildSemanticGeometryArtifacts(root);
  const second = buildSemanticGeometryArtifacts(root);
  const firstHashes = artifactHashes(first);
  const secondHashes = artifactHashes(second);
  if (JSON.stringify(firstHashes) !== JSON.stringify(secondHashes)) throw new Error("SEMANTIC_GEOMETRY_PREPARATION_NOT_DETERMINISTIC");
  writeSemanticGeometryArtifacts(root, first);
  process.stdout.write(`${JSON.stringify({ status: first.geometryPreflight.status, blockerCodes: first.geometryPreflight.blockerCodes, candidateGenerationEligible: first.geometryPreflight.status === "READY", candidateGenerated: false, paths: PATHS, hashes: firstHashes, deterministic: true, executionActivity: first.geometryPreflight.executionActivity }, null, 2)}\n`);
}

if (require.main === module) main();
module.exports = { PATHS, buildSemanticGeometryArtifacts, artifactHashes, writeSemanticGeometryArtifacts };
