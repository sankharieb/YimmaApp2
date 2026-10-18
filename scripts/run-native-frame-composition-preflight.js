"use strict";

const fs = require("fs");
const path = require("path");
const {
  createNativeProductionFrame,
  createNativeProductionFrameHumanReview,
  runNativeFrameCompositionPreflight,
  stableHash,
} = require("../lib/native-production-frame-engine");
const { createAssetEntityCompositionRepository } = require("../lib/yimma-studio/asset-entity-composition");

function writeJson(root, relativePath, value) {
  const absolutePath = path.join(root, relativePath);
  fs.mkdirSync(path.dirname(absolutePath), { recursive: true });
  fs.writeFileSync(absolutePath, `${JSON.stringify(value, null, 2)}\n`);
  return absolutePath;
}

async function main() {
  const root = path.resolve(__dirname, "..");
  const requestPath = "data/native-production-frame-engine/brush_hair_scene_03.v1.json";
  const first = runNativeFrameCompositionPreflight({ root, requestPath });
  const second = runNativeFrameCompositionPreflight({ root, requestPath });
  if (first.preflightSha256 !== second.preflightSha256 || stableHash(first.ownershipGraph) !== stableHash(second.ownershipGraph)) throw new Error("COMPOSITION_PREFLIGHT_NOT_DETERMINISTIC");
  if (first.status !== "BLOCKED") throw new Error("SCENE_COMPOSITION_EXPECTED_BLOCKED");

  const candidatePath = "data/production-frames/brush_hair/scene_03/brush_hair_scene_03_native_candidate_v1.png";
  const candidateManifest = JSON.parse(fs.readFileSync(path.join(root, candidatePath.replace(/\.png$/, ".manifest.json")), "utf8"));
  const review = createNativeProductionFrameHumanReview({
    candidateExecutionId: candidateManifest.executionId,
    candidatePath,
    candidateSha256: candidateManifest.outputSha256,
    decision: "REJECTED",
    reasons: ["DUPLICATE_REQUIRED_OBJECT", "REQUIRED_CONTACT_UNCLEAR", "TEACHING_ACTION_UNCLEAR", "SCENE_INTEGRATION_FAILURE"],
    dimensionAssessments: {
      yimmaIdentitySourcePreservation: "PASS",
      requiredObjectClarity: "FAIL",
      requiredContactClarity: "FAIL",
      teachingActionClarity: "FAIL",
      sceneIntegration: "FAIL",
    },
    identitySourcePreservation: "TRANSFORMED_SOURCE_ASSET_PRESERVED",
    reviewRecordedDate: "2026-08-16",
  });

  const engineAttempt = await createNativeProductionFrame({ root, requestPath });
  if (engineAttempt.frameStatus !== "BLOCKED_PRECOMPOSITION" || engineAttempt.pixelCompositionCount !== 0) throw new Error("NATIVE_FRAME_ENGINE_DID_NOT_FAIL_CLOSED");

  const repository = createAssetEntityCompositionRepository({ projectRoot: root });
  const catalog = repository.loadCatalog();
  const artifacts = {
    catalog: "data/native-production-frame-engine/asset_entity_composition_v1.json",
    graph: "data/native-production-frame-engine/scene_03_entity_ownership_graph_v1.json",
    preflight: "data/native-production-frame-engine/scene_03_composition_preflight_v1.json",
    review: "data/production-frames/brush_hair/scene_03/brush_hair_scene_03_native_candidate_v1.review.json",
  };
  writeJson(root, artifacts.catalog, catalog);
  writeJson(root, artifacts.graph, first.ownershipGraph);
  writeJson(root, artifacts.preflight, first);
  writeJson(root, artifacts.review, review);
  process.stdout.write(`${JSON.stringify({
    status: first.status,
    blockerCodes: first.blockerCodes,
    pixelCompositionCount: engineAttempt.pixelCompositionCount,
    artifacts,
    hashes: {
      catalog: stableHash(catalog),
      graph: stableHash(first.ownershipGraph),
      preflight: first.preflightSha256,
      review: stableHash(review),
    },
    deterministic: true,
  }, null, 2)}\n`);
}

main().catch((error) => {
  console.error(error instanceof Error ? error.stack || error.message : error);
  process.exit(1);
});
