"use strict";

const assert = require("assert");
const fs = require("fs");
const os = require("os");
const path = require("path");
const { createStudioAssetRegistry } = require("../../lib/yimma-studio/asset-registry");
const { createOpenAiProductionSceneAdapter } = require("../../lib/provider-adapters/openai/openaiProductionSceneAdapter");
const { translateOpenAiProductionSceneRequest } = require("../../lib/provider-adapters/openai/openaiProductionSceneTranslator");
const {
  HUMAN_REVIEW_REASONS,
  buildBrushHairScene3ProductionRequest,
  buildFirstBrushHairScene3HumanReview,
  buildProductionSceneRegenerationSpecification,
  createProductionSceneReferenceResolver,
  createProductionSceneArtifactRepository,
  createProductionSceneRenderer,
  evaluateProductionSceneQuality,
} = require("../../lib/production-scene-renderer");

function runProductionVisualQualityTests() {
  const projectRoot = path.resolve(__dirname, "..", "..");
  const assetRegistry = createStudioAssetRegistry({ projectRoot });
  const request = buildBrushHairScene3ProductionRequest({ createdAt: "2026-08-08T00:00:00.000Z" });
  const resolution = createProductionSceneReferenceResolver({ projectRoot, assetRegistry, now: "2026-08-08T00:00:01.000Z" })
    .resolveProductionSceneReferences(request, { now: "2026-08-08T00:00:01.000Z" });
  assert.strictEqual(resolution.ok, true);
  const renderer = createProductionSceneRenderer({ providerProfiles: [] });
  const prepared = renderer.prepareSceneExecution(resolution.resolvedRequest, resolution.referencePackage, { now: "2026-08-08T00:00:02.000Z" });
  assert.strictEqual(prepared.ok, true);
  const direction = prepared.executionRequest.visualDirection;
  assert.deepStrictEqual(direction.visualHierarchy.map((entry) => entry.role), ["TEACHING_ACTION", "LEARNER", "REQUIRED_TEACHING_OBJECT", "YIMMA", "ENVIRONMENT"]);
  assert.strictEqual(direction.subjectFraming.cameraFraming, "MEDIUM");
  assert.strictEqual(direction.subjectFraming.learnerRole, "DOMINANT_PRIMARY_SUBJECT");
  assert.strictEqual(direction.actionVisibility.contactZone, "HAIRBRUSH_BRISTLES_TOUCH_TOP_OF_HAIR");
  assert.strictEqual(direction.actionVisibility.requiredContactVisibility, "VERY_HIGH");
  assert.strictEqual(direction.identityPriority.yimma.authorityOrder[0], "CANONICAL_IDENTITY");
  assert.strictEqual(direction.identityPriority.yimma.poseGuidance.authority, "HIGH_POSE_ONLY");
  assert.strictEqual(direction.identityPriority.learner.canonicalIdentity.authority, "VERY_HIGH");
  assert.strictEqual(direction.environmentComplexity, "MINIMAL");
  assert.strictEqual(direction.sensoryLoad, "LOW");
  assert.deepStrictEqual(direction.negativeVisualConstraints.map((entry) => entry.category), ["NON_ESSENTIAL_PROP", "DECORATIVE_CLUTTER", "REPEATED_ENVIRONMENT_ELEMENT", "DISTRACTING_BACKGROUND_DETAIL"]);
  assert.strictEqual(JSON.stringify(direction).includes("rubber ducks"), false);
  assert.strictEqual(/openai|model|prompt|endpoint|apiKey/i.test(JSON.stringify(direction)), false);

  const technicalOnly = evaluateProductionSceneQuality({ technicalInspection: { passed: true } });
  assert.strictEqual(technicalOnly.state, "REQUIRES_HUMAN_REVIEW");
  assert.strictEqual(technicalOnly.publicationEligible, false);
  assert.strictEqual(technicalOnly.dimensions.technicalIntegrity.status, "PASS");
  assert.strictEqual(technicalOnly.dimensions.technicalIntegrity.confidence, null);

  const review = buildFirstBrushHairScene3HumanReview("production_scene_result_f02be2d54a9e17ee02e3", "2026-08-09T01:33:43.596Z");
  assert.strictEqual(review.decision, "REGENERATE");
  assert.deepStrictEqual(review.reasons, ["MASCOT_IDENTITY_DRIFT", "TEACHING_ACTION_NOT_DOMINANT", "SENSORY_CLUTTER"]);
  ["LEARNER_IDENTITY_DRIFT", "TEACHING_ACTION_UNCLEAR", "REQUIRED_CONTACT_UNCLEAR", "REQUIRED_OBJECT_UNCLEAR", "ENVIRONMENT_DOMINATES", "SCENE_INTEGRATION_FAILURE", "QUALITY_BELOW_TARGET"].forEach((reason) => assert(HUMAN_REVIEW_REASONS.includes(reason)));
  assert.strictEqual(review.publicationEligible, false);
  const failedQuality = evaluateProductionSceneQuality({ technicalInspection: { passed: true }, humanReview: review });
  assert.strictEqual(failedQuality.state, "FAILED_HUMAN_REVIEW");
  assert.strictEqual(failedQuality.dimensions.identityFidelity.status, "FAIL");
  assert.strictEqual(failedQuality.dimensions.teachingActionClarity.status, "FAIL");
  assert.strictEqual(failedQuality.dimensions.sensorySimplicity.status, "FAIL");

  const regeneration = buildProductionSceneRegenerationSpecification(review);
  const regenerationAgain = buildProductionSceneRegenerationSpecification(review);
  assert.deepStrictEqual(regeneration, regenerationAgain);
  assert.strictEqual(regeneration.adjustments.length, 3);
  assert.strictEqual(regeneration.adjustments[0].directives.canonicalYimmaAuthority, "MAXIMIZE");
  assert.strictEqual(regeneration.adjustments[1].directives.cameraFraming, "MEDIUM");
  assert.strictEqual(regeneration.adjustments[2].directives.removeNonessentialProps, true);
  assert.strictEqual(regeneration.adjustments[2].directives.environmentComplexity, "MINIMAL");

  const regeneratedDraft = buildBrushHairScene3ProductionRequest({
    sceneRenderRequestId: "production_scene_request_brush_hair_scene_3_regeneration_1",
    createdAt: "2026-08-09T02:00:00.000Z",
    regeneration: {
      rootSceneRenderRequestId: "production_scene_request_brush_hair_scene_3_v1",
      parentSceneRenderResultId: review.sceneRenderResultId,
      regenerationAttempt: 1,
      humanReviewDecision: review.decision,
      humanReviewReasons: [...review.reasons],
      regenerationSpecificationId: regeneration.regenerationSpecificationId,
      specification: regeneration,
    },
  });
  const regeneratedResolution = createProductionSceneReferenceResolver({ projectRoot, assetRegistry, now: "2026-08-09T02:00:01.000Z" })
    .resolveProductionSceneReferences(regeneratedDraft, { now: "2026-08-09T02:00:01.000Z" });
  assert.strictEqual(regeneratedResolution.ok, true);
  const regeneratedPrepared = renderer.prepareSceneExecution(regeneratedResolution.resolvedRequest, regeneratedResolution.referencePackage, { now: "2026-08-09T02:00:02.000Z" });
  assert.strictEqual(regeneratedPrepared.ok, true);
  assert.strictEqual(regeneratedPrepared.executionRequest.regeneration.regenerationAttempt, 1);
  assert.strictEqual(regeneratedPrepared.executionRequest.visualDirection.regenerationAdjustments.length, 3);

  const adapter = createOpenAiProductionSceneAdapter({ projectRoot, assetRegistry, client: {} });
  const references = adapter._internal.resolveReferences(regeneratedPrepared.executionRequest);
  assert.deepStrictEqual(references.map((entry) => entry.referenceRole), ["YIMMA_CANONICAL_IDENTITY", "LEARNER_CANONICAL_IDENTITY", "LEARNER_POSE_GUIDANCE", "YIMMA_POSE_GUIDANCE", "OBJECT_APPEARANCE", "ENVIRONMENT_GUIDANCE"]);
  const translated = translateOpenAiProductionSceneRequest(regeneratedPrepared.executionRequest, regeneratedPrepared.generationSpec, references);
  assert(translated.prompt.includes("sole PRIMARY authority"));
  assert(translated.prompt.includes("MEDIUM educational demonstration shot"));
  assert(translated.prompt.includes("MINIMAL"));
  assert(translated.prompt.includes("MASCOT_IDENTITY_DRIFT"));
  assert.strictEqual(translated.primaryReferenceId, "canonical_front_v1");

  const tempRoot = fs.mkdtempSync(path.join(os.tmpdir(), "yimma-regeneration-guard-"));
  try {
    const repository = createProductionSceneArtifactRepository({ dataRoot: tempRoot });
    const original = { sceneRenderResultId: "original_result", marker: "must remain unchanged" };
    repository.persistRenderResult(original);
    repository.assertRegenerationAttemptAvailable("regeneration_request_1");
    repository.persistPreparedExecution({
      request: { sceneRenderRequestId: "regeneration_request_1" },
      referencePackage: { referencePackageId: "references_1" },
      executionRequest: { executionRequestId: "execution_1" },
      diagnostics: [],
    });
    assert.throws(() => repository.assertRegenerationAttemptAvailable("regeneration_request_1"), (error) => error.code === "REGENERATION_ATTEMPT_ALREADY_EXISTS");
    assert.deepStrictEqual(JSON.parse(fs.readFileSync(path.join(repository.roots.results, "original_result.json"), "utf8")), original);
  } finally {
    fs.rmSync(tempRoot, { recursive: true, force: true });
  }
}

module.exports = { runProductionVisualQualityTests };
