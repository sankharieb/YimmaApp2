"use strict";

const fs = require("fs");
const path = require("path");
const { createNativeProductionFrame } = require("../lib/native-production-frame-engine");
const { PATHS, buildSemanticGeometryArtifacts, writeSemanticGeometryArtifacts } = require("./build-semantic-geometry-artifacts");

async function main() {
  const root = path.resolve(__dirname, "..");
  const artifacts = buildSemanticGeometryArtifacts(root);
  if (artifacts.geometryPreflight.status !== "READY") throw new Error(`SEMANTIC_GEOMETRY_NOT_READY:${artifacts.geometryPreflight.blockerCodes.join(",")}`);
  for (const fact of ["attachmentConstraintSatisfied", "contactConstraintSatisfied", "objectContinuitySatisfied", "entityOwnershipSatisfied", "compositionPreflightReady"]) {
    if (artifacts.geometryPreflight[fact] !== true) throw new Error(`SEMANTIC_GEOMETRY_GATE_FAILED:${fact}`);
  }
  const outputPath = path.join(root, artifacts.request.output);
  if (fs.existsSync(outputPath)) throw new Error("CANDIDATE_THREE_ALREADY_EXISTS");
  writeSemanticGeometryArtifacts(root, artifacts);
  const result = await createNativeProductionFrame({ root, requestPath: PATHS.candidateRequest });
  if (!result.manifest || result.manifest.frameStatus !== "CANDIDATE_CREATED") throw new Error("CANDIDATE_THREE_NOT_CREATED");
  process.stdout.write(`${JSON.stringify({ frameStatus: result.manifest.frameStatus, humanReviewStatus: result.manifest.humanReviewStatus, approvalState: result.manifest.approvalState, animationSourceEligible: result.manifest.animationSourceEligible, pixelCompositionCount: result.manifest.pixelCompositionCount, output: result.manifest.output, dimensions: result.manifest.dimensions, outputSha256: result.manifest.outputSha256, outputBytes: result.manifest.outputBytes, geometryPreflight: result.manifest.geometryPreflight, externalActivity: result.manifest.qualityReport.externalActivity }, null, 2)}\n`);
}

main().catch((error) => { console.error(error instanceof Error ? error.stack || error.message : error); process.exit(1); });
