"use strict";

const fs = require("fs");
const path = require("path");
const { createStudioAssetRegistry } = require("../lib/yimma-studio/asset-registry");
const { createProviderProfileRegistry } = require("../lib/provider-manager/providerProfileRegistry");
const { createOpenAiProductionSceneAdapter } = require("../lib/provider-adapters/openai/openaiProductionSceneAdapter");
const {
  buildBrushHairScene3ProductionRequest,
  buildProductionSceneRegenerationSpecification,
  createHumanProductionReview,
  createProductionSceneArtifactRepository,
  createProductionSceneReferenceResolver,
  createProductionSceneRenderer,
  dimension,
  evaluateProductionSceneQuality,
} = require("../lib/production-scene-renderer");

const PROFILE_ID = "provider_profile_openai_production_integrated_scene_v1";
const ROOT_REQUEST_ID = "production_scene_request_brush_hair_scene_3_v1";
const PARENT_RESULT_ID = "production_scene_result_96fa44a05180a4a26ea3";
const ATTEMPT_REQUEST_ID = "production_scene_request_brush_hair_scene_3_identity_lock_regeneration_2";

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
  const parent = repository.explain(PARENT_RESULT_ID)?.result;
  if (!parent || parent.requestId !== "production_scene_request_brush_hair_scene_3_regeneration_1") throw new Error("SPRINT_5_1_PARENT_RESULT_NOT_FOUND");
  repository.assertRegenerationAttemptAvailable(ATTEMPT_REQUEST_ID);

  const review = createHumanProductionReview({
    sceneRenderResultId: PARENT_RESULT_ID,
    decision: "REGENERATE",
    reasons: ["MASCOT_IDENTITY_DRIFT"],
    reviewedAt: parent.completedAt,
    dimensionAssessments: {
      identityFidelity: dimension("FAIL"),
      yimmaIdentityFidelity: dimension("FAIL"),
      learnerIdentityFidelity: dimension("PASS"),
      teachingActionClarity: dimension("PASS"),
      requiredContactClarity: dimension("PASS"),
      requiredObjectClarity: dimension("PASS"),
      sceneIntegration: dimension("PASS"),
      sensorySimplicity: dimension("PASS"),
      compositionQuality: dimension("PASS"),
      environmentSupport: dimension("PASS"),
    },
  });
  const specification = buildProductionSceneRegenerationSpecification(review);
  repository.persistHumanReview(review);
  repository.persistQualityEvaluation(PARENT_RESULT_ID, evaluateProductionSceneQuality({
    technicalInspection: parent.diagnostics.deterministicQualityChecks,
    humanReview: review,
  }));
  repository.persistRegenerationSpecification(specification);

  const request = buildBrushHairScene3ProductionRequest({
    sceneRenderRequestId: ATTEMPT_REQUEST_ID,
    regeneration: {
      rootSceneRenderRequestId: ROOT_REQUEST_ID,
      parentSceneRenderResultId: PARENT_RESULT_ID,
      regenerationAttempt: 2,
      humanReviewDecision: review.decision,
      humanReviewReasons: [...review.reasons],
      regenerationSpecificationId: specification.regenerationSpecificationId,
      specification,
    },
  });
  const assetRegistry = createStudioAssetRegistry({ projectRoot });
  const resolution = createProductionSceneReferenceResolver({ projectRoot, assetRegistry }).resolveProductionSceneReferences(request);
  if (!resolution.ok) throw Object.assign(new Error("IDENTITY_LOCK_REFERENCE_RESOLUTION_BLOCKED"), { diagnostics: resolution.diagnostics });
  const apiKey = readLocalOpenAiKey(projectRoot);
  if (!apiKey) throw new Error("LIVE_RENDER_NOT_RUN_CREDENTIALS_UNAVAILABLE");
  const profile = createProviderProfileRegistry({ projectRoot }).getProviderProfile(PROFILE_ID);
  const renderer = createProductionSceneRenderer({
    projectRoot,
    artifactRepository: repository,
    providerProfiles: [profile],
    adapters: { [PROFILE_ID]: createOpenAiProductionSceneAdapter({ projectRoot, assetRegistry, apiKey }) },
  });
  const rendered = await renderer.renderScene(resolution.resolvedRequest, resolution.referencePackage);
  if (!rendered.ok) throw Object.assign(new Error(rendered.code || "IDENTITY_LOCK_REGENERATION_FAILED"), { diagnostics: rendered.diagnostics });
  repository.persistQualityEvaluation(rendered.result.sceneRenderResultId, rendered.result.productionQuality);
  process.stdout.write(`${JSON.stringify({
    status: rendered.result.status,
    providerProfileId: rendered.result.providerProfileId,
    rootSceneRenderRequestId: ROOT_REQUEST_ID,
    parentSceneRenderResultId: PARENT_RESULT_ID,
    sceneRenderRequestId: rendered.result.requestId,
    sceneRenderResultId: rendered.result.sceneRenderResultId,
    regenerationAttempt: 2,
    outputPath: rendered.result.generatedAssetPath,
    outputMimeType: rendered.result.generatedAssetMimeType,
    outputDimensions: { width: rendered.result.width, height: rendered.result.height },
    technicalInspection: rendered.result.productionQuality.dimensions.technicalIntegrity.status,
    identityEvaluationStatus: rendered.identityDiagnostic.identityEvaluationStatus,
    identityDiagnosticId: rendered.identityDiagnostic.identityDiagnosticId,
    characterLockVersion: rendered.prepared.executionRequest.identityLock.characterLockVersion,
    humanReviewStatus: "REQUIRED",
    publicationEligible: false,
  }, null, 2)}\n`);
}

run().catch((error) => {
  process.stderr.write(`${JSON.stringify({ status: "BLOCKED", blocker: error.code || error.message, diagnostics: error.diagnostics || null }, null, 2)}\n`);
  process.exit(1);
});

module.exports = { run };
