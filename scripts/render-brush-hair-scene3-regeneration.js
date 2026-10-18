"use strict";

const fs = require("fs");
const path = require("path");
const { createStudioAssetRegistry } = require("../lib/yimma-studio/asset-registry");
const { createProviderProfileRegistry } = require("../lib/provider-manager/providerProfileRegistry");
const { createOpenAiProductionSceneAdapter } = require("../lib/provider-adapters/openai/openaiProductionSceneAdapter");
const {
  buildBrushHairScene3ProductionRequest,
  buildFirstBrushHairScene3HumanReview,
  buildProductionSceneRegenerationSpecification,
  createProductionSceneArtifactRepository,
  createProductionSceneReferenceResolver,
  createProductionSceneRenderer,
  evaluateProductionSceneQuality,
} = require("../lib/production-scene-renderer");

const PROFILE_ID = "provider_profile_openai_production_integrated_scene_v1";
const ROOT_REQUEST_ID = "production_scene_request_brush_hair_scene_3_v1";
const PARENT_RESULT_ID = "production_scene_result_f02be2d54a9e17ee02e3";

function readLocalOpenAiKey(projectRoot) {
  if (process.env.OPENAI_API_KEY) return process.env.OPENAI_API_KEY;
  for (const fileName of [".env.local", ".env"]) {
    const filePath = path.join(projectRoot, fileName);
    if (!fs.existsSync(filePath)) continue;
    const match = fs.readFileSync(filePath, "utf8").match(/^\s*OPENAI_API_KEY\s*=\s*(.+?)\s*$/m);
    const value = match?.[1]?.trim().replace(/^(['"])(.*)\1$/, "$2");
    if (value) return value;
  }
  return null;
}

async function run() {
  const projectRoot = path.resolve(__dirname, "..");
  const repository = createProductionSceneArtifactRepository({ projectRoot });
  const original = repository.explain(PARENT_RESULT_ID)?.result;
  if (!original || original.requestId !== ROOT_REQUEST_ID) throw new Error("ORIGINAL_SCENE_3_RESULT_NOT_FOUND");
  const review = buildFirstBrushHairScene3HumanReview(PARENT_RESULT_ID, original.completedAt);
  const specification = buildProductionSceneRegenerationSpecification(review);
  repository.persistHumanReview(review);
  repository.persistQualityEvaluation(PARENT_RESULT_ID, evaluateProductionSceneQuality({ technicalInspection: original.diagnostics.deterministicQualityChecks, humanReview: review }));
  repository.persistRegenerationSpecification(specification);

  const request = buildBrushHairScene3ProductionRequest({
    sceneRenderRequestId: "production_scene_request_brush_hair_scene_3_regeneration_1",
    regeneration: {
      rootSceneRenderRequestId: ROOT_REQUEST_ID,
      parentSceneRenderResultId: PARENT_RESULT_ID,
      regenerationAttempt: 1,
      humanReviewDecision: review.decision,
      humanReviewReasons: [...review.reasons],
      regenerationSpecificationId: specification.regenerationSpecificationId,
      specification,
    },
  });
  repository.assertRegenerationAttemptAvailable(request.sceneRenderRequestId);
  const assetRegistry = createStudioAssetRegistry({ projectRoot });
  const resolution = createProductionSceneReferenceResolver({ projectRoot, assetRegistry }).resolveProductionSceneReferences(request);
  if (!resolution.ok) throw Object.assign(new Error("REGENERATION_REFERENCE_RESOLUTION_BLOCKED"), { diagnostics: resolution.diagnostics });
  const apiKey = readLocalOpenAiKey(projectRoot);
  if (!apiKey) throw new Error("LIVE_RENDER_NOT_RUN_CREDENTIALS_UNAVAILABLE");
  const providerProfile = createProviderProfileRegistry({ projectRoot }).getProviderProfile(PROFILE_ID);
  const renderer = createProductionSceneRenderer({
    projectRoot,
    artifactRepository: repository,
    providerProfiles: [providerProfile],
    adapters: { [PROFILE_ID]: createOpenAiProductionSceneAdapter({ projectRoot, assetRegistry, apiKey }) },
  });
  const rendered = await renderer.renderScene(resolution.resolvedRequest, resolution.referencePackage);
  if (!rendered.ok) throw Object.assign(new Error(rendered.code || "REGENERATION_FAILED"), { diagnostics: rendered.diagnostics });
  repository.persistQualityEvaluation(rendered.result.sceneRenderResultId, rendered.result.productionQuality);
  process.stdout.write(`${JSON.stringify({
    status: rendered.result.status,
    rootSceneRenderRequestId: ROOT_REQUEST_ID,
    parentSceneRenderResultId: PARENT_RESULT_ID,
    sceneRenderRequestId: rendered.result.requestId,
    sceneRenderResultId: rendered.result.sceneRenderResultId,
    regenerationAttempt: 1,
    regenerationSpecificationId: specification.regenerationSpecificationId,
    outputPath: rendered.result.generatedAssetPath,
    sha256: rendered.result.sha256,
    technicalInspection: rendered.result.productionQuality.dimensions.technicalIntegrity.status,
    productionQuality: rendered.result.productionQuality.state,
    humanReviewStatus: "REQUIRED",
    publicationEligible: rendered.result.productionQuality.publicationEligible,
  }, null, 2)}\n`);
}

run().catch((error) => {
  process.stderr.write(`${JSON.stringify({ status: "BLOCKED", blocker: error.code || error.message, diagnostics: error.diagnostics || null }, null, 2)}\n`);
  process.exit(1);
});

module.exports = { run };
