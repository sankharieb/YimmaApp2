"use strict";

const fs = require("fs");
const path = require("path");
const { createNativeProductionFrame, evaluateCandidateGenerationGate } = require("../lib/native-production-frame-engine");
const { PATHS, buildSprintArtifacts } = require("./build-character-interaction-primitive-artifacts");

async function main() {
  const root = path.resolve(__dirname, "..");
  const artifacts = buildSprintArtifacts(root);
  const gate = evaluateCandidateGenerationGate(artifacts.preflight);
  if (!gate.eligible) throw new Error(`${gate.code}:${artifacts.preflight.blockerCodes.join(",")}`);
  const outputPath = path.join(root, artifacts.candidateRequest.output);
  if (fs.existsSync(outputPath)) throw new Error("CANDIDATE_TWO_ALREADY_EXISTS");
  const result = await createNativeProductionFrame({ root, requestPath: PATHS.candidateRequest });
  if (!result.manifest || result.manifest.frameStatus !== "CANDIDATE_CREATED") throw new Error("CANDIDATE_TWO_NOT_CREATED");
  process.stdout.write(`${JSON.stringify({
    frameStatus: result.manifest.frameStatus,
    humanReviewStatus: result.manifest.humanReviewStatus,
    approvalState: result.manifest.approvalState,
    animationSourceEligible: result.manifest.animationSourceEligible,
    pixelCompositionCount: result.manifest.pixelCompositionCount,
    output: result.manifest.output,
    dimensions: result.manifest.dimensions,
    outputSha256: result.manifest.outputSha256,
    outputBytes: result.manifest.outputBytes,
    externalActivity: result.manifest.qualityReport.externalActivity,
  }, null, 2)}\n`);
}

main().catch((error) => {
  console.error(error instanceof Error ? error.stack || error.message : error);
  process.exit(1);
});
