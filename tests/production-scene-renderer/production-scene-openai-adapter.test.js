"use strict";

const assert = require("assert");
const fs = require("fs");
const path = require("path");
const sharp = require("sharp");
const { createStudioAssetRegistry } = require("../../lib/yimma-studio/asset-registry");
const { createProviderProfileRegistry } = require("../../lib/provider-manager/providerProfileRegistry");
const { createOpenAiProductionSceneAdapter } = require("../../lib/provider-adapters/openai/openaiProductionSceneAdapter");
const {
  PRODUCTION_SCENE_REQUIRED_CAPABILITIES,
  buildBrushHairScene3ProductionRequest,
  createProductionSceneReferenceResolver,
  createProductionSceneRenderer,
} = require("../../lib/production-scene-renderer");

const PROFILE_ID = "provider_profile_openai_production_integrated_scene_v1";

async function runProductionSceneOpenAiAdapterTests() {
  const projectRoot = path.resolve(__dirname, "..", "..");
  const registry = createStudioAssetRegistry({ projectRoot });
  const profile = createProviderProfileRegistry({
    profilesRoot: path.join(projectRoot, "data", "provider-manager", "profiles"),
  }).getProviderProfile(PROFILE_ID);
  const eligibilityRenderer = createProductionSceneRenderer({ providerProfiles: [profile], adapters: {} });
  const evaluation = eligibilityRenderer.providerBridge.evaluateProductionProfile(profile);
  assert.strictEqual(evaluation.eligible, true);
  assert.deepStrictEqual(evaluation.missingCapabilities, []);
  assert(PRODUCTION_SCENE_REQUIRED_CAPABILITIES.every((capability) => profile.capabilities.includes(capability)));

  const request = buildBrushHairScene3ProductionRequest({ createdAt: "2026-08-08T00:00:00.000Z" });
  const resolver = createProductionSceneReferenceResolver({ projectRoot, assetRegistry: registry, now: "2026-08-08T00:00:01.000Z" });
  const resolution = resolver.resolveProductionSceneReferences(request, { now: "2026-08-08T00:00:01.000Z" });
  assert.strictEqual(resolution.ok, true, JSON.stringify(resolution.diagnostics, null, 2));

  const selectedIds = new Set([
    resolution.referencePackage.environment.assetId,
    ...resolution.referencePackage.yimma.canonicalReferences.map((entry) => entry.assetId),
    resolution.referencePackage.yimma.pose.assetId,
    ...resolution.referencePackage.learner.canonicalReferences.map((entry) => entry.assetId),
    ...resolution.referencePackage.learner.poseReferences.map((entry) => entry.assetId),
    ...resolution.referencePackage.objects.map((entry) => entry.assetId),
  ]);
  [
    "environment_bathroom_v1_var1",
    "canonical_front_v1",
    "pose_brush_hair_v1",
    "learner_generic_stylized_child_v1",
    "learner_pose_brush_hair_start_v1",
    "object_hair_brush_v2",
  ].forEach((assetId) => assert(selectedIds.has(assetId), `Missing real Scene 3 reference ${assetId}`));

  const noAdapterRenderer = createProductionSceneRenderer({ providerProfiles: [profile], adapters: {} });
  const noAdapterPrepared = noAdapterRenderer.prepareSceneExecution(resolution.resolvedRequest, resolution.referencePackage, { now: "2026-08-08T00:00:02.000Z" });
  assert.strictEqual(noAdapterPrepared.ok, true);
  const noAdapterSelection = noAdapterRenderer.providerBridge.selectProvider(noAdapterPrepared.executionRequest);
  assert.strictEqual(noAdapterSelection.ok, false);
  assert.strictEqual(noAdapterSelection.code, "PRODUCTION_SCENE_PROVIDER_NOT_AVAILABLE");

  const neutralContract = JSON.stringify(noAdapterPrepared.executionRequest);
  assert.strictEqual(/[A-Za-z]:\\|\/Users\/|\/home\/|file:\/\//.test(neutralContract), false);
  assert.strictEqual(/"(model|prompt|endpoint|apiKey|providerPayload)"\s*:/.test(neutralContract), false);

  const fixturePng = await sharp({
    create: { width: 1536, height: 1024, channels: 3, background: { r: 92, g: 146, b: 184 } },
  }).png().toBuffer();
  let capturedPayload = null;
  let genericImageCalled = false;
  const client = {
    async generateImage() {
      genericImageCalled = true;
      throw new Error("Generic image path must not be used.");
    },
    async generateSceneImage() {
      throw new Error("Legacy scene image path must not be used.");
    },
    async generateProductionSceneImage(payload) {
      capturedPayload = payload;
      return { body: { data: [{ b64_json: fixturePng.toString("base64") }] }, latencyMs: 10, statusCode: 200 };
    },
  };
  const mediaRoot = path.join(projectRoot, "data", "production-scene-renderer", `.sprint5-test-media-${process.pid}`);
  try {
    const adapter = createOpenAiProductionSceneAdapter({ projectRoot, assetRegistry: registry, client, mediaRoot });
    const renderer = createProductionSceneRenderer({
      projectRoot,
      providerProfiles: [profile],
      adapters: { [PROFILE_ID]: adapter },
    });
    const rendered = await renderer.renderScene(resolution.resolvedRequest, resolution.referencePackage, {
      persist: false,
      now: "2026-08-08T00:00:03.000Z",
    });
    assert.strictEqual(rendered.ok, true);
    assert.strictEqual(genericImageCalled, false);
    assert(capturedPayload);
    assert.strictEqual(capturedPayload.model, "gpt-image-1");
    assert.strictEqual(capturedPayload.input_fidelity, "high");
    assert.strictEqual(capturedPayload.size, "1536x1024");
    assert.strictEqual(capturedPayload.referenceImages.length, noAdapterPrepared.executionRequest.references.length);
    assert.deepStrictEqual(new Set(capturedPayload.referenceImages.map((entry) => entry.id)), new Set(noAdapterPrepared.executionRequest.references.map((entry) => entry.referenceId)));
    assert(capturedPayload.prompt.includes("BRISTLES_CONTACT"));
    assert(capturedPayload.prompt.includes("HOLDS"));
    assert(capturedPayload.prompt.includes("yellow shirt"));
    assert(capturedPayload.prompt.includes("object_hair_brush_v2"));
    assert.strictEqual(rendered.prepared.referencePackage, resolution.referencePackage);
    assert.strictEqual(rendered.result.status, "COMPLETED");
    assert.strictEqual(rendered.result.generatedAssetMimeType, "image/png");
    assert.strictEqual(rendered.result.width, 1024);
    assert.strictEqual(rendered.result.height, 768);
    assert.strictEqual(rendered.result.qualityHandoff.deterministicQualityPassed, true);
    assert.strictEqual(rendered.result.finalFrameApprovedForReview, true);
    assert.strictEqual(rendered.result.publishApproved, false);
    assert.strictEqual(rendered.result.outputLineage.sceneRenderRequestId, request.sceneRenderRequestId);
    assert.strictEqual(rendered.result.outputLineage.referencePackageId, resolution.referencePackage.referencePackageId);
    assert.strictEqual(rendered.result.outputLineage.providerExecutionId, rendered.result.executionTrace.providerExecutionId);
    assert.strictEqual(rendered.result.outputLineage.sceneRenderResultId, rendered.result.sceneRenderResultId);
    assert.strictEqual(rendered.result.identityConfidence, null);
    assert.strictEqual(rendered.result.actionClarityConfidence, null);
    assert.strictEqual(rendered.result.sceneIntegrationConfidence, null);
  } finally {
    fs.rmSync(mediaRoot, { recursive: true, force: true });
  }

  const productionSources = [
    "productionSceneRenderer.js",
    "productionSceneOutputInspection.js",
    "productionSceneShadowExecution.js",
  ].map((fileName) => fs.readFileSync(path.join(projectRoot, "lib", "production-scene-renderer", fileName), "utf8")).join("\n");
  assert.strictEqual(productionSources.includes("sceneCompositor"), false);
  assert.strictEqual(productionSources.includes("openai_scene_image_v1"), false);
  assert.strictEqual(productionSources.includes("buildChildSvg"), false);
}

module.exports = { runProductionSceneOpenAiAdapterTests };
