"use strict";

const fs = require("fs");
const path = require("path");
const { createStudioAssetRegistry } = require("../lib/yimma-studio/asset-registry");
const { createProviderProfileRegistry } = require("../lib/provider-manager/providerProfileRegistry");
const { createOpenAiProductionSceneAdapter } = require("../lib/provider-adapters/openai/openaiProductionSceneAdapter");
const {
  buildBrushHairScene3ProductionRequest,
  createProductionSceneArtifactRepository,
  createProductionSceneReferenceResolver,
  createProductionSceneRenderer,
  explainProductionSceneReferenceResolution,
} = require("../lib/production-scene-renderer");

const PROFILE_ID = "provider_profile_openai_production_integrated_scene_v1";

function readLocalOpenAiKey(projectRoot) {
  if (process.env.OPENAI_API_KEY) return process.env.OPENAI_API_KEY;
  for (const fileName of [".env.local", ".env"]) {
    const filePath = path.join(projectRoot, fileName);
    if (!fs.existsSync(filePath)) continue;
    const match = fs.readFileSync(filePath, "utf8").match(/^\s*OPENAI_API_KEY\s*=\s*(.+?)\s*$/m);
    if (!match) continue;
    const value = match[1].trim().replace(/^(['"])(.*)\1$/, "$2");
    if (value) return value;
  }
  return null;
}

function outputReport(value) {
  process.stdout.write(`${JSON.stringify(value, null, 2)}\n`);
}

async function run() {
  const projectRoot = path.resolve(__dirname, "..");
  const apiKey = readLocalOpenAiKey(projectRoot);
  const assetRegistry = createStudioAssetRegistry({ projectRoot });
  const profileRegistry = createProviderProfileRegistry({ projectRoot });
  const providerProfile = profileRegistry.getProviderProfile(PROFILE_ID);
  const request = buildBrushHairScene3ProductionRequest();
  const resolver = createProductionSceneReferenceResolver({ projectRoot, assetRegistry });
  const resolution = resolver.resolveProductionSceneReferences(request);
  if (!resolution.ok) {
    outputReport({
      status: "BLOCKED",
      providerProfileId: PROFILE_ID,
      sceneRenderRequestId: request.sceneRenderRequestId,
      referencePackageId: null,
      outputPath: null,
      finalFrameApprovedForReview: false,
      blocker: explainProductionSceneReferenceResolution(resolution).blockers,
    });
    process.exitCode = 1;
    return;
  }

  const artifactRepository = createProductionSceneArtifactRepository({ projectRoot });
  const adapters = apiKey ? {
    [PROFILE_ID]: createOpenAiProductionSceneAdapter({ projectRoot, assetRegistry, apiKey }),
  } : {};
  const renderer = createProductionSceneRenderer({
    projectRoot,
    artifactRepository,
    providerProfiles: [providerProfile],
    adapters,
  });
  const prepared = renderer.prepareSceneExecution(resolution.resolvedRequest, resolution.referencePackage);
  if (!prepared.ok) {
    outputReport({
      status: "BLOCKED",
      providerProfileId: PROFILE_ID,
      sceneRenderRequestId: request.sceneRenderRequestId,
      referencePackageId: resolution.referencePackage.referencePackageId,
      outputPath: null,
      finalFrameApprovedForReview: false,
      blocker: prepared.diagnostics,
    });
    process.exitCode = 1;
    return;
  }

  if (!apiKey) {
    artifactRepository.persistPreparedExecution(prepared);
    outputReport({
      status: "PRODUCTION_SCENE_PROVIDER_NOT_AVAILABLE",
      providerProfileId: PROFILE_ID,
      sceneRenderRequestId: request.sceneRenderRequestId,
      referencePackageId: resolution.referencePackage.referencePackageId,
      outputPath: null,
      outputMimeType: null,
      outputDimensions: null,
      qualityHandoffStatus: "NOT_RUN",
      finalFrameApprovedForReview: false,
      liveRenderRan: false,
      blocker: "LIVE_RENDER_NOT_RUN_CREDENTIALS_UNAVAILABLE",
    });
    return;
  }

  const rendered = await renderer.renderScene(resolution.resolvedRequest, resolution.referencePackage);
  if (!rendered.ok) {
    outputReport({
      status: rendered.code || "FAILED",
      providerProfileId: PROFILE_ID,
      sceneRenderRequestId: request.sceneRenderRequestId,
      referencePackageId: resolution.referencePackage.referencePackageId,
      outputPath: null,
      finalFrameApprovedForReview: false,
      liveRenderRan: true,
      blocker: rendered.diagnostics || rendered.code || "PRODUCTION_SCENE_RENDER_FAILED",
    });
    process.exitCode = 1;
    return;
  }

  outputReport({
    status: rendered.result.status,
    providerProfileId: rendered.result.providerProfileId,
    sceneRenderRequestId: rendered.result.requestId,
    referencePackageId: rendered.result.referencePackageId,
    providerExecutionId: rendered.result.executionTrace.providerExecutionId,
    sceneRenderResultId: rendered.result.sceneRenderResultId,
    outputPath: rendered.result.generatedAssetPath,
    outputMimeType: rendered.result.generatedAssetMimeType,
    outputDimensions: { width: rendered.result.width, height: rendered.result.height },
    qualityHandoffStatus: rendered.result.qualityHandoff.deterministicQualityPassed ? "PASSED" : "FAILED",
    deterministicQualityChecks: rendered.result.qualityHandoff.deterministicQualityChecks,
    finalFrameApprovedForReview: rendered.result.finalFrameApprovedForReview,
    publishApproved: rendered.result.publishApproved,
    liveRenderRan: true,
    blocker: null,
  });
}

run().catch((error) => {
  outputReport({
    status: "FAILED",
    providerProfileId: PROFILE_ID,
    outputPath: null,
    finalFrameApprovedForReview: false,
    liveRenderRan: Boolean(readLocalOpenAiKey(path.resolve(__dirname, ".."))),
    blocker: error.code || error.message,
  });
  process.exit(1);
});

module.exports = { readLocalOpenAiKey, run };
