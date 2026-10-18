"use strict";

const assert = require("assert");
const fs = require("fs");
const os = require("os");
const path = require("path");
const {
  PRODUCTION_SCENE_REQUIRED_CAPABILITIES,
  buildProductionSceneVideoMetadata,
  createProductionSceneArtifactRepository,
  createProductionSceneProviderBridge,
  createProductionSceneRenderer,
  createTestOnlyProductionSceneProviderMock,
  deriveNextSceneContinuityFromResolvedScene,
  prepareBrushHairShadowExecution,
} = require("../../lib/production-scene-renderer");
const { clone, buildRequest } = require("./fixtures");
const {
  buildControlledAssets,
  buildBrushHairStudioRequest,
  createControlledResolverOptions,
} = require("./studio-reference-fixtures");

function resolveControlled(sceneIndex, previousSceneResolution = null) {
  const request = buildBrushHairStudioRequest(sceneIndex);
  const options = createControlledResolverOptions();
  const renderer = createProductionSceneRenderer({ providerProfiles: [] });
  const shadow = prepareBrushHairShadowExecution(request, {
    ...options,
    renderer,
    previousSceneResolution,
  });
  assert.strictEqual(shadow.status, "PROVIDER_NOT_AVAILABLE");
  return shadow;
}

function assertNoProviderContamination(value) {
  const serialized = JSON.stringify(value).toLowerCase();
  ["openai", "leonardo", "gemini", "runway", "kling", "luma", "apikey", "credentials"].forEach((term) => {
    assert.strictEqual(serialized.includes(term), false, `execution contract leaked ${term}`);
  });
  const walk = (entry) => {
    if (!entry || typeof entry !== "object") return;
    Object.entries(entry).forEach(([key, child]) => {
      assert.strictEqual(["provider", "providerid", "providerprofileid", "model", "prompt", "rawprompt", "providerpayload"].includes(key.toLowerCase()), false, `forbidden execution key ${key}`);
      walk(child);
    });
  };
  walk(value);
}

async function runProductionSceneRendererServiceTests() {
  const scene3 = resolveControlled(3);
  const scene4 = resolveControlled(4, scene3.resolution);

  const derivedScene4 = deriveNextSceneContinuityFromResolvedScene(buildBrushHairStudioRequest(4), scene3.resolution);
  const scene3Binding = scene3.resolution.resolvedRequest.continuity.objects[0];
  const scene4Binding = derivedScene4.continuity.objects[0];
  const priorBinding = derivedScene4.continuity.previousScene.continuityEvidence.objectBindings[0];
  assert.strictEqual(scene4Binding.continuityId, scene3Binding.continuityId);
  assert.strictEqual(priorBinding.continuityId, scene3Binding.continuityId);
  assert.strictEqual(scene4Binding.assetId, scene3Binding.assetId);
  assert.strictEqual(priorBinding.assetId, scene3Binding.assetId);

  const renderer = createProductionSceneRenderer({ providerProfiles: [] });
  assert.strictEqual(renderer.validateRequest(scene3.resolution.resolvedRequest).valid, true, "valid request accepted");
  const unresolved = renderer.prepareSceneExecution(buildRequest("DRAFT"), scene3.resolution.referencePackage);
  assert.strictEqual(unresolved.code, "PRODUCTION_SCENE_REQUEST_UNRESOLVED");

  const invalidPackage = clone(scene3.resolution.referencePackage);
  invalidPackage.learner.canonicalReferences[0].productionEligible = false;
  const invalidReferenceResult = renderer.prepareSceneExecution(scene3.resolution.resolvedRequest, invalidPackage);
  assert.strictEqual(invalidReferenceResult.code, "PRODUCTION_SCENE_REFERENCE_PACKAGE_INVALID");

  const prepared3 = scene3.prepared;
  const prepared4 = scene4.prepared;
  assertNoProviderContamination(prepared3.executionRequest);
  assertNoProviderContamination(prepared3.generationSpec);
  assert.strictEqual(prepared3.executionRequest.capabilityRequirements.capabilityId, "productionIntegratedSceneV1");
  assert.deepStrictEqual(prepared3.executionRequest.teachingAction, scene3.resolution.resolvedRequest.teachingAction);
  assert.strictEqual(prepared3.executionRequest.identityLock.identityLockRequired, true);
  assert.ok(prepared3.executionRequest.identityLock.forbiddenIdentityChanges.some((entry) => entry.includes("generic axolotl")));
  assert.strictEqual(prepared3.executionRequest.learnerContinuity.learnerContinuityId, "learner_continuity_generic_v1");
  assert.ok(prepared3.executionRequest.references.every((entry) => entry.referenceId && !Object.prototype.hasOwnProperty.call(entry, "repositoryRelativePath")));
  assert.ok(prepared3.executionRequest.forbiddenVisualOutcomes.includes("cutout or sticker collage appearance"));

  const scene3Relationships = prepared3.executionRequest.requiredRelationships;
  assert.ok(scene3Relationships.some((entry) => entry.contactType === "HOLDS"));
  assert.ok(scene3Relationships.some((entry) => entry.contactType === "BRISTLES_CONTACT" && entry.targetBodyRegion === "hair"));
  assert.strictEqual(buildProductionSceneVideoMetadata(scene3.resolution.resolvedRequest, scene3.resolution.referencePackage).motionIntent, "CONTACT_OBJECT");

  assert.strictEqual(prepared4.executionRequest.learnerContinuity.learnerContinuityId, prepared3.executionRequest.learnerContinuity.learnerContinuityId);
  assert.deepStrictEqual(prepared4.executionRequest.continuity.objectContinuityIds, prepared3.executionRequest.continuity.objectContinuityIds);
  assert.ok(prepared4.executionRequest.requiredRelationships.some((entry) => entry.motionVector?.y === 1 && entry.startPosition === "top_of_hair" && entry.endPosition === "lower_hair"));
  const video3a = buildProductionSceneVideoMetadata(scene3.resolution.resolvedRequest, scene3.resolution.referencePackage);
  const video3b = buildProductionSceneVideoMetadata(scene3.resolution.resolvedRequest, scene3.resolution.referencePackage);
  const video4 = buildProductionSceneVideoMetadata(scene4.resolution.resolvedRequest, scene4.resolution.referencePackage);
  assert.strictEqual(video4.motionIntent, "DOWNWARD_STROKE");
  assert.strictEqual(video3a.continuityFingerprint, video3b.continuityFingerprint);
  assert.ok(video4.recommendedClipDurationMs > 0);
  assert.deepStrictEqual(video4.startState, scene4.resolution.resolvedRequest.teachingAction.startState);
  assert.deepStrictEqual(video4.endState, scene4.resolution.resolvedRequest.teachingAction.endState);
  assert.ok(video4.previousFrameReference);
  assert.ok(video4.nextSceneTransitionIntent);

  const missingLearnerAssets = buildControlledAssets().filter((asset) => !["learner_pose", "learner", "character"].includes(asset.category));
  const learnerBlockedOptions = createControlledResolverOptions(missingLearnerAssets);
  const learnerBlocked = prepareBrushHairShadowExecution(buildBrushHairStudioRequest(3), {
    ...learnerBlockedOptions,
    renderer: createProductionSceneRenderer({ providerProfiles: [] }),
  });
  assert.strictEqual(learnerBlocked.status, "BLOCKED");
  assert.strictEqual(learnerBlocked.code, "PRODUCTION_LEARNER_REFERENCE_NOT_AVAILABLE");
  assert.ok(learnerBlocked.diagnostics.some((entry) => entry.code === "PRODUCTION_LEARNER_REFERENCE_NOT_AVAILABLE"));

  const noProvider = renderer.providerBridge.selectProvider(prepared3.executionRequest);
  assert.strictEqual(noProvider.code, "PRODUCTION_SCENE_PROVIDER_NOT_AVAILABLE");
  const testMock = createTestOnlyProductionSceneProviderMock();
  const testBridge = createProductionSceneProviderBridge({
    providerProfiles: [testMock.profile],
    adapters: { [testMock.profile.profileId]: testMock.adapter },
  });
  assert.strictEqual(testBridge.evaluateProductionProfile(testMock.profile).testOnly, true);
  assert.strictEqual(testBridge.selectProvider(prepared3.executionRequest).ok, false, "test-only mock cannot be production-selected");

  const abstractProfile = {
    profileId: "provider_profile_integrated_scene_contract_test_v1",
    capabilities: [...PRODUCTION_SCENE_REQUIRED_CAPABILITIES],
    qualityTier: "PRODUCTION",
    metadata: {},
  };
  const adapter = {
    async executeIntegratedScene() {
      return {
        executionStatus: "COMPLETED",
        executionId: "execution_contract_test_1",
        output: {
          repositoryRelativePath: "data/production-scene-renderer/media/contract-test.png",
          mimeType: "image/png",
          width: 1024,
          height: 768,
          sha256: "e".repeat(64),
        },
        rawProviderPayload: { mustNotSurvive: true },
      };
    },
  };
  const executableRenderer = createProductionSceneRenderer({ providerProfiles: [abstractProfile], adapters: { [abstractProfile.profileId]: adapter } });
  const rendered = await executableRenderer.renderScene(scene3.resolution.resolvedRequest, scene3.resolution.referencePackage, { persist: false, now: "2026-08-08T06:00:00.000Z" });
  assert.strictEqual(rendered.ok, true);
  assert.strictEqual(rendered.result.status, "COMPLETED");
  assert.strictEqual(rendered.result.publishApproved, false);
  assert.strictEqual(JSON.stringify(rendered.result).includes("mustNotSurvive"), false);
  assert.strictEqual(rendered.result.videoReadyMetadata.motionIntent, "CONTACT_OBJECT");
  assert.strictEqual(rendered.result.qualityHandoff.containsYimma, null);

  const tempRoot = fs.mkdtempSync(path.join(os.tmpdir(), "yimma-production-scene-renderer-"));
  try {
    const repository = createProductionSceneArtifactRepository({ dataRoot: tempRoot });
    const artifactPaths = repository.persistPreparedExecution(prepared3);
    repository.persistRenderResult(rendered.result);
    assert.ok(Object.values(artifactPaths).every((entry) => !path.isAbsolute(entry)));
    const explanation = repository.explain(rendered.result.sceneRenderResultId);
    assert.strictEqual(explanation.result.outputLineage.referencePackageId, scene3.resolution.referencePackage.referencePackageId);
  } finally {
    fs.rmSync(tempRoot, { recursive: true, force: true });
  }

  const executionJson = JSON.stringify(prepared3.executionRequest);
  assert.strictEqual(/[A-Za-z]:\\\\/.test(executionJson), false, "no absolute Windows paths");
  const productionSources = [
    "productionSceneRenderer.js",
    "productionSceneExecutionRequest.js",
    "productionSceneProviderBridge.js",
  ].map((fileName) => fs.readFileSync(path.join(__dirname, "..", "..", "lib", "production-scene-renderer", fileName), "utf8")).join("\n");
  assert.strictEqual(productionSources.includes("sceneCompositor"), false);
  assert.strictEqual(productionSources.includes("buildChildSvg"), false);
  assert.strictEqual(/require\(["']sharp["']\)/.test(productionSources), false);
}

module.exports = { runProductionSceneRendererServiceTests };
