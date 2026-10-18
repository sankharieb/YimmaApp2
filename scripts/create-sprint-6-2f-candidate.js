"use strict";

const fs = require("fs");
const path = require("path");
const { createNativeProductionFrame } = require("../lib/native-production-frame-engine");
const { PATHS, buildInteractionOcclusionArtifacts, writeInteractionOcclusionArtifacts } = require("./build-interaction-occlusion-artifacts");

async function main() {
  const root = path.resolve(__dirname, "..");
  const artifacts = buildInteractionOcclusionArtifacts(root);
  if (artifacts.geometryPreflight.status !== "READY") throw new Error("SEMANTIC_GEOMETRY_NOT_READY");
  if (artifacts.occlusionPreflight.status !== "READY") throw new Error(`INTERACTION_OCCLUSION_NOT_READY:${artifacts.occlusionPreflight.blockerCodes.join(",")}`);
  const integrity = JSON.parse(fs.readFileSync(path.join(root, "data/character-interaction-primitives/learner_right_hand_grip_ready_near_head_v1.layer-integrity.json"), "utf8"));
  if (integrity.status !== "PASS" || integrity.exactVisiblePixelRecomposition !== true) throw new Error("LAYER_RECOMPOSITION_INTEGRITY_NOT_READY");
  const outputPath = path.join(root, artifacts.request.output);
  if (fs.existsSync(outputPath)) throw new Error("CANDIDATE_FOUR_ALREADY_EXISTS");
  writeInteractionOcclusionArtifacts(root, artifacts);
  const result = await createNativeProductionFrame({ root, requestPath: PATHS.candidateRequest });
  if (!result.manifest) throw new Error("CANDIDATE_FOUR_NOT_CREATED");
  process.stdout.write(`${JSON.stringify({ output: result.manifest.output, outputSha256: result.manifest.outputSha256, dimensions: result.manifest.dimensions, outputBytes: result.manifest.outputBytes, pixelCompositionCount: result.manifest.pixelCompositionCount, humanReviewStatus: result.manifest.humanReviewStatus, approvalState: result.manifest.approvalState, animationSourceEligible: result.manifest.animationSourceEligible }, null, 2)}\n`);
}

main().catch((error) => { console.error(error instanceof Error ? error.stack || error.message : error); process.exit(1); });
