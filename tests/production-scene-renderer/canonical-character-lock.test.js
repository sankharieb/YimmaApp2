"use strict";

const assert = require("assert");
const crypto = require("crypto");
const fs = require("fs");
const path = require("path");
const { createStudioAssetRegistry } = require("../../lib/yimma-studio/asset-registry");
const { createOpenAiProductionSceneAdapter } = require("../../lib/provider-adapters/openai/openaiProductionSceneAdapter");
const { translateOpenAiProductionSceneRequest } = require("../../lib/provider-adapters/openai/openaiProductionSceneTranslator");
const {
  buildBrushHairScene3ProductionRequest,
  buildCanonicalCharacterLock,
  buildCharacterIdentityDiagnostic,
  buildProductionSceneRegenerationSpecification,
  createHumanProductionReview,
  createProductionSceneReferenceResolver,
  createProductionSceneRenderer,
  dimension,
  evaluateProductionSceneQuality,
} = require("../../lib/production-scene-renderer");

function clone(value) { return JSON.parse(JSON.stringify(value)); }

function runCanonicalCharacterLockTests() {
  const projectRoot = path.resolve(__dirname, "..", "..");
  const assetRegistry = createStudioAssetRegistry({ projectRoot });
  const parentPath = path.join(projectRoot, "data", "production-scene-renderer", "results", "production_scene_result_96fa44a05180a4a26ea3.json");
  const parentHashBefore = crypto.createHash("sha256").update(fs.readFileSync(parentPath)).digest("hex");
  const review = createHumanProductionReview({
    sceneRenderResultId: "production_scene_result_96fa44a05180a4a26ea3",
    decision: "REGENERATE",
    reasons: ["MASCOT_IDENTITY_DRIFT"],
    reviewedAt: "2026-08-09T02:01:53.451Z",
    dimensionAssessments: { yimmaIdentityFidelity: dimension("FAIL") },
  });
  const specification = buildProductionSceneRegenerationSpecification(review);
  const request = buildBrushHairScene3ProductionRequest({
    sceneRenderRequestId: "production_scene_request_brush_hair_scene_3_identity_lock_regeneration_2",
    createdAt: "2026-08-09T03:00:00.000Z",
    regeneration: {
      rootSceneRenderRequestId: "production_scene_request_brush_hair_scene_3_v1",
      parentSceneRenderResultId: review.sceneRenderResultId,
      regenerationAttempt: 2,
      humanReviewDecision: "REGENERATE",
      humanReviewReasons: ["MASCOT_IDENTITY_DRIFT"],
      regenerationSpecificationId: specification.regenerationSpecificationId,
      specification,
    },
  });
  const resolution = createProductionSceneReferenceResolver({ projectRoot, assetRegistry, now: "2026-08-09T03:00:01.000Z" }).resolveProductionSceneReferences(request, { now: "2026-08-09T03:00:01.000Z" });
  assert.strictEqual(resolution.ok, true);
  const renderer = createProductionSceneRenderer({ providerProfiles: [] });
  const prepared = renderer.prepareSceneExecution(resolution.resolvedRequest, resolution.referencePackage, { now: "2026-08-09T03:00:02.000Z" });
  assert.strictEqual(prepared.ok, true);
  const lock = prepared.executionRequest.identityLock;
  assert.strictEqual(lock.contractName, "CanonicalCharacterLock");
  assert.strictEqual(lock.canonicalIdentityAssetId, "canonical_front_v1");
  assert.strictEqual(lock.canonicalIdentityReference.role, "YIMMA_CANONICAL_IDENTITY");
  assert.strictEqual(lock.identityAuthority, "PRIMARY");
  assert.strictEqual(lock.poseGuidanceReference.assetId, "pose_brush_hair_v1");
  assert.strictEqual(lock.poseGuidanceReference.role, "YIMMA_POSE_GUIDANCE");
  assert.strictEqual(lock.poseAuthority, "POSE_GUIDANCE_ONLY");
  assert(lock.protectedTraits.includes("eyeGeometry"));
  assert(lock.protectedTraits.includes("gillCount"));
  assert(lock.forbiddenIdentityChanges.includes("species reinterpretation"));
  assert.strictEqual(lock.continuityMetadata.continuityConfidenceState, "NOT_EVALUATED");
  assert.strictEqual(lock.continuityMetadata.humanIdentityApprovalState, "REVIEW_REQUIRED");
  assert.strictEqual(lock.continuityMetadata.previousApprovedYimmaFrameReference, null);

  const swapped = clone(resolution.referencePackage);
  const canonical = swapped.yimma.canonicalReferences[0];
  swapped.yimma.canonicalReferences[0] = swapped.yimma.pose;
  swapped.yimma.pose = canonical;
  assert.throws(() => buildCanonicalCharacterLock(resolution.resolvedRequest, swapped), (error) => error.code === "CANONICAL_YIMMA_IDENTITY_REFERENCE_REQUIRED");
  assert.notStrictEqual(lock.canonicalIdentityAssetId, resolution.referencePackage.learner.canonicalReferences[0].assetId);
  assert.notStrictEqual(lock.canonicalIdentityAssetId, resolution.referencePackage.environment.assetId);

  const adapter = createOpenAiProductionSceneAdapter({ projectRoot, assetRegistry, client: {} });
  const references = adapter._internal.resolveReferences(prepared.executionRequest);
  assert.deepStrictEqual(references.map((entry) => entry.referenceRole), ["YIMMA_CANONICAL_IDENTITY", "LEARNER_CANONICAL_IDENTITY", "LEARNER_POSE_GUIDANCE", "YIMMA_POSE_GUIDANCE", "OBJECT_APPEARANCE", "ENVIRONMENT_GUIDANCE"]);
  const payload = translateOpenAiProductionSceneRequest(prepared.executionRequest, prepared.generationSpec, references);
  lock.protectedTraits.forEach((trait) => assert(payload.prompt.includes(trait)));
  lock.forbiddenIdentityChanges.forEach((change) => assert(payload.prompt.includes(change)));
  assert.strictEqual(payload.primaryReferenceId, "canonical_front_v1");
  assert.strictEqual(payload.input_fidelity, "high");

  const fakeResult = { sceneRenderResultId: "result_identity_test", requestId: request.sceneRenderRequestId };
  const diagnosticA = buildCharacterIdentityDiagnostic({ result: fakeResult, executionRequest: prepared.executionRequest });
  const diagnosticB = buildCharacterIdentityDiagnostic({ result: fakeResult, executionRequest: prepared.executionRequest });
  assert.deepStrictEqual(diagnosticA, diagnosticB);
  assert.strictEqual(diagnosticA.characterLockVersion, "1.0.0");
  assert.strictEqual(diagnosticA.identityEvaluationStatus, "NOT_EVALUATED");
  assert.strictEqual(diagnosticA.inputFidelityMode, "HIGH_GLOBAL");

  const technicalOnly = evaluateProductionSceneQuality({ technicalInspection: { passed: true } });
  assert.strictEqual(technicalOnly.dimensions.technicalIntegrity.status, "PASS");
  assert.strictEqual(technicalOnly.dimensions.yimmaIdentityFidelity.status, "NOT_EVALUATED");
  assert.strictEqual(technicalOnly.state, "REQUIRES_HUMAN_REVIEW");
  assert.strictEqual(technicalOnly.publicationEligible, false);
  assert.strictEqual(request.regeneration.rootSceneRenderRequestId, "production_scene_request_brush_hair_scene_3_v1");
  assert.strictEqual(request.regeneration.parentSceneRenderResultId, "production_scene_result_96fa44a05180a4a26ea3");
  assert.strictEqual(request.regeneration.regenerationAttempt, 2);
  assert.strictEqual(crypto.createHash("sha256").update(fs.readFileSync(parentPath)).digest("hex"), parentHashBefore);

  const productionSources = [
    "productionSceneRenderer.js", "canonicalCharacterLock.js", "characterIdentityDiagnostic.js",
  ].map((name) => fs.readFileSync(path.join(projectRoot, "lib", "production-scene-renderer", name), "utf8")).join("\n");
  assert.strictEqual(/require\(["']sharp["']\)/.test(productionSources), false);
  assert.strictEqual(productionSources.includes("sceneCompositor"), false);
  const cliSource = fs.readFileSync(path.join(projectRoot, "scripts", "regenerate-brush-hair-scene3-identity-lock.js"), "utf8");
  assert.strictEqual(/scene[_ -]?4|video generation|renderVideo/i.test(cliSource), false);
}

module.exports = { runCanonicalCharacterLockTests };
