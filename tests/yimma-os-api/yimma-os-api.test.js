"use strict";

/* global __dirname */

const fs = require("fs");
const os = require("os");
const path = require("path");
const assert = require("assert");
const { Buffer } = require("buffer");
const { startServer } = require("../../server/yimma-os-api/index");
const { createMissionRuntimeService } = require("../../lib/mission-runtime/missionRuntimeService");
const { createProviderManagerService } = require("../../lib/provider-manager/providerManagerService");
const { createProviderAdapterInterface } = require("../../lib/provider-adapters/providerAdapterInterface");
const { createLessonComposerService } = require("../../lib/lesson-composer/lessonComposerService");
const { createLessonProductionService } = require("../../lib/lesson-production/lessonProductionService");
const { createProductionLesson } = require("../../lib/yimma-os/createLessonFlow");
const {
  buildDefaultLearnerVisualIdentityContract,
} = require("../../lib/learner-identity/learnerVisualIdentityContract");

async function requestJson(baseUrl, pathname, options = {}) {
  const response = await fetch(`${baseUrl}${pathname}`, {
    headers: {
      "content-type": "application/json",
      ...(options.headers || {}),
    },
    ...options,
  });
  const body = await response.json();
  return { response, body };
}

async function createApiHarness() {
  return createApiHarnessWithOptions({});
}

async function createApiHarnessWithOptions(options = {}) {
  const tempRoot = fs.mkdtempSync(path.join(os.tmpdir(), "yimma-os-api-"));
  const missionRuntimeService = createMissionRuntimeService({
    dataRoot: path.join(tempRoot, "mission-runtime"),
    pipelineOptions: {
      dataRoot: path.join(tempRoot, "pipeline-runs"),
    },
    providerManagerService: createProviderManagerService({
      dataRoot: path.join(tempRoot, "provider-manager"),
    }),
    providerAdapterInterface: createProviderAdapterInterface({
      dataRoot: path.join(tempRoot, "provider-adapters"),
      openAiAdapterEnabled: options.openAiAdapterEnabled,
      openAiApiKey: options.openAiApiKey,
      fetchImpl: options.fetchImpl,
    }),
  });
  const lessonComposerService = createLessonComposerService({
    dataRoot: path.join(tempRoot, "lesson-composer"),
  });
  const lessonProductionService = createLessonProductionService({
    projectRoot: path.resolve(__dirname, "../.."),
    dataRoot: path.join(tempRoot, "lesson-production"),
    lessonComposerService,
  });
  const started = startServer({
    host: "127.0.0.1",
    port: 0,
    missionRuntimeService,
    lessonProductionService,
  });
  if (!started.server.listening) {
    await new Promise((resolve, reject) => {
      started.server.once("listening", resolve);
      started.server.once("error", reject);
    });
  }
  const address = started.server.address();
  const baseUrl = `http://${address.address}:${address.port}`;
  return {
    tempRoot,
    baseUrl,
    missionRuntimeService,
    close: () =>
      new Promise((resolve, reject) => {
        started.server.close((error) => (error ? reject(error) : resolve()));
      }),
  };
}

function withLocalMockOverride(executor) {
  const previousOverride = process.env.ADAPTER_OVERRIDE;
  process.env.ADAPTER_OVERRIDE = "local_mock";
  return Promise.resolve()
    .then(executor)
    .finally(() => {
      if (previousOverride == null) {
        delete process.env.ADAPTER_OVERRIDE;
      } else {
        process.env.ADAPTER_OVERRIDE = previousOverride;
      }
    });
}

async function runYimmaOsApiTests() {
  await withLocalMockOverride(async () => {
    const harness = await createApiHarness();
    try {
      assert.strictEqual(
        path.relative(
          harness.tempRoot,
          harness.missionRuntimeService._internal.pipelineOrchestrator._internal.dataRoot
        ).startsWith(".."),
        false,
        "API test pipeline artifacts must stay inside the configured temporary root"
      );
      const { response, body } = await requestJson(harness.baseUrl, "/health");
      assert.strictEqual(response.status, 200);
      assert.strictEqual(body.ok, true);
      assert.strictEqual(body.data.status, "ok");
    } finally {
      await harness.close();
    }
  });

  await withLocalMockOverride(async () => {
    const harness = await createApiHarness();
    try {
      const studioResult = await requestJson(harness.baseUrl, "/studio/lessons/build", {
        method: "POST",
        body: JSON.stringify({
          lessonId: "brush_hair_basic",
          intent: "teach_brush_hair",
          title: "Brush Your Hair",
          learnerProfile: {
            supportLevel: "moderate",
            languageLevel: "simple",
            sensoryPreference: "calm",
            repetitionLevel: "high",
          },
          outputIntent: "training_video",
        }),
      });
      assert.strictEqual(studioResult.response.status, 200);
      assert.strictEqual(studioResult.body.ok, true);
      assert.strictEqual(studioResult.body.data.lessonPlan.lessonId, "brush_hair_basic");
      assert.strictEqual(studioResult.body.data.lessonPlan.scenes.length, 10);
      assert.strictEqual(studioResult.body.data.productionStatus.status, "blocked");
      assert.strictEqual(studioResult.body.data.renderManifest.renderManifestVersion, "1.0");
      assert.strictEqual(studioResult.body.data.rendererDryRun.rendererMode, "dry_run");
      assert.strictEqual(
        JSON.stringify(studioResult.body.data.lessonPlan).includes(".png"),
        false
      );
      assert.strictEqual(
        JSON.stringify(studioResult.body.data.renderManifest).includes("C:\\\\"),
        false
      );
    } finally {
      await harness.close();
    }
  });

  await withLocalMockOverride(async () => {
    const harness = await createApiHarness();
    try {
      const createResult = await requestJson(harness.baseUrl, "/missions", {
        method: "POST",
        body: JSON.stringify({
          childId: "marcus_demo",
          requestedSkill: "brush_hair",
          requestedBy: "caregiver",
          priority: 1,
          metadata: {
            source: "local_api",
          },
        }),
      });
      assert.strictEqual(createResult.response.status, 201);
      assert.strictEqual(createResult.body.ok, true);
      assert.strictEqual(createResult.body.data.status, "QUEUED");

      const runResult = await requestJson(harness.baseUrl, `/missions/${createResult.body.data.missionId}/run`, {
        method: "POST",
        body: JSON.stringify({}),
      });
      assert.strictEqual(runResult.response.status, 200);
      assert.strictEqual(runResult.body.ok, true);
      assert.strictEqual(runResult.body.data.status, "COMPLETED");
      const expectedExecutionMode =
        String(process.env.ADAPTER_OVERRIDE || "").trim().toLowerCase() === "openai_image"
          ? "openai_image_v1"
          : "local_contract_validation";
      assert.strictEqual(runResult.body.data.executionMode, expectedExecutionMode);
      assert.strictEqual(runResult.body.data.executionModeSource, "ProviderExecutionResult");
      assert.strictEqual(runResult.body.data.artifactCount, 13);

      const getResult = await requestJson(harness.baseUrl, `/missions/${createResult.body.data.missionId}`);
      assert.strictEqual(getResult.response.status, 200);
      assert.strictEqual(getResult.body.ok, true);
      assert.strictEqual(getResult.body.data.status, "COMPLETED");

      const timelineResult = await requestJson(harness.baseUrl, `/missions/${createResult.body.data.missionId}/timeline`);
      assert.strictEqual(timelineResult.response.status, 200);
      assert(
        timelineResult.body.data.timeline.some((entry) => entry.eventType === "ProviderExecutionCompleted"),
        "Expected provider execution event in mission timeline"
      );

      const explainResult = await requestJson(harness.baseUrl, `/missions/${createResult.body.data.missionId}/explain`);
      assert.strictEqual(explainResult.response.status, 200);
      assert.strictEqual(explainResult.body.ok, true);
      assert(explainResult.body.data.explainability.pipeline);
      assert(explainResult.body.data.explainability.providerPlanning);
      assert(explainResult.body.data.explainability.providerExecution);

      const inspectResult = await requestJson(harness.baseUrl, `/missions/${createResult.body.data.missionId}/inspect`);
      assert.strictEqual(inspectResult.response.status, 200);
      assert.strictEqual(inspectResult.body.ok, true);
      assert.strictEqual(inspectResult.body.data.status, "COMPLETED");
      assert.strictEqual(inspectResult.body.data.requestedSkill, "brush_hair");
      assert.strictEqual(inspectResult.body.data.executionMode, expectedExecutionMode);
      assert.strictEqual(inspectResult.body.data.executionModeSource, "ProviderExecutionResult");
      assert.strictEqual(inspectResult.body.data.artifactCount, 13);
      assert(Array.isArray(inspectResult.body.data.timeline));
      assert(Array.isArray(inspectResult.body.data.artifacts));
      assert(inspectResult.body.data.telemetry);
      assert(inspectResult.body.data.explainability);
      assert(inspectResult.body.data.pipelineSummary);
      assert(inspectResult.body.data.lessonVisualSequence);
      assert.strictEqual(inspectResult.body.data.lessonVisualSequence.sceneCount, 6);
      assert.strictEqual(inspectResult.body.data.lessonVisualSequence.sceneAssets.length, 6);
      assert.strictEqual(inspectResult.body.data.lessonVisualSequence.status, "GENERATED");
      assert.strictEqual(inspectResult.body.data.lessonVisualSequence.error, undefined);
      assert.strictEqual(inspectResult.body.data.lessonVisualSequence.sceneDiagnostics.length, 6);
      assert.strictEqual(
        inspectResult.body.data.lessonVisualSequence.sceneDiagnostics[1].resolvedAssetId,
        "pose_point_right_v1_var3"
      );
      assert.strictEqual(
        inspectResult.body.data.lessonVisualSequence.sceneDiagnostics[1].relativePath,
        "assets/mascot/poses/mascot_pose_point_right.png"
      );
      assert.strictEqual(
        inspectResult.body.data.lessonVisualSequence.sceneDiagnostics[0].resolvedAssetId,
        "pose_idle_v1"
      );
      assert.strictEqual(
        inspectResult.body.data.lessonVisualSequence.sceneDiagnostics[5].resolvedAssetId,
        "pose_celebrate_v4"
      );
      assert.strictEqual(
        inspectResult.body.data.lessonVisualSequence.sceneDiagnostics[2].resolvedAssetId,
        "pose_brush_hair_v1"
      );
      assert.strictEqual(
        inspectResult.body.data.lessonVisualSequence.sceneDiagnostics[3].resolvedAssetId,
        "pose_brush_hair_v1"
      );
      assert.deepStrictEqual(inspectResult.body.data.generatedImage, {
        available: false,
        reason: "local_mock_adapter_produces_no_image",
      });
      assert.deepStrictEqual(inspectResult.body.data.qualityAssessment, {
        qualityStatus: "prototype",
        providerQualityTier: "prototype",
        identityConfidence: 0.2,
        educationalConfidence: 0.2,
        sceneCompleteness: 0.25,
        providerConfidence: 0.35,
        requiresHumanReview: true,
        recommendedAction: "prototype_only",
        flags: ["local_mock_execution"],
      });
      assert.deepStrictEqual(inspectResult.body.data.humanReview, {
        reviewed: false,
        officialAssetEligible: false,
        publicationStatus: "NOT_REVIEWED",
      });
      assert.deepStrictEqual(inspectResult.body.data.providerExecutionDiagnostics, {
        providerExecutionResultId: inspectResult.body.data.providerExecutionDiagnostics.providerExecutionResultId,
        executionMode: "local_contract_validation",
        kind: null,
        containsMascotReference: false,
      });

      const reviewCreateResult = await requestJson(
        harness.baseUrl,
        `/missions/${createResult.body.data.missionId}/reviews`,
        {
          method: "POST",
          body: JSON.stringify({
            providerExecutionResultId:
              inspectResult.body.data.providerExecutionDiagnostics.providerExecutionResultId,
            reviewerId: "michel_local",
            reviewerRole: "developer",
            decision: "APPROVED",
            reasons: ["approved_for_prototype"],
            notes: "Prototype review",
          }),
        }
      );
      assert.strictEqual(reviewCreateResult.response.status, 201);
      assert.strictEqual(reviewCreateResult.body.ok, true);
      assert.strictEqual(reviewCreateResult.body.data.decision, "APPROVED");
      assert.strictEqual(reviewCreateResult.body.data.officialAssetEligible, false);
      assert.strictEqual(reviewCreateResult.body.data.publicationStatus, "PROTOTYPE_ONLY");

      const latestReviewResult = await requestJson(
        harness.baseUrl,
        `/missions/${createResult.body.data.missionId}/reviews/latest`
      );
      assert.strictEqual(latestReviewResult.response.status, 200);
      assert.strictEqual(latestReviewResult.body.ok, true);
      assert.strictEqual(latestReviewResult.body.data.reviewId, reviewCreateResult.body.data.reviewId);
      assert.strictEqual(latestReviewResult.body.data.decision, "APPROVED");

      const reviewGetResult = await requestJson(
        harness.baseUrl,
        `/reviews/${reviewCreateResult.body.data.reviewId}`
      );
      assert.strictEqual(reviewGetResult.response.status, 200);
      assert.strictEqual(reviewGetResult.body.ok, true);
      assert.strictEqual(reviewGetResult.body.data.reviewId, reviewCreateResult.body.data.reviewId);

      const reviewsListResult = await requestJson(harness.baseUrl, "/reviews");
      assert.strictEqual(reviewsListResult.response.status, 200);
      assert.strictEqual(reviewsListResult.body.ok, true);
      assert.strictEqual(reviewsListResult.body.data.reviews.length, 1);

      const inspectAfterReview = await requestJson(
        harness.baseUrl,
        `/missions/${createResult.body.data.missionId}/inspect`
      );
      assert.deepStrictEqual(inspectAfterReview.body.data.humanReview, {
        reviewed: true,
        reviewId: reviewCreateResult.body.data.reviewId,
        decision: "APPROVED",
        reasons: ["approved_for_prototype"],
        officialAssetEligible: false,
        publicationStatus: "PROTOTYPE_ONLY",
      });
      assert.deepStrictEqual(inspectAfterReview.body.data.lineage, {
        rootMissionId: createResult.body.data.missionId,
        parentMissionId: null,
        regenerationAttempt: 0,
        children: [],
      });
      assert.deepStrictEqual(inspectAfterReview.body.data.regeneration, {
        actionable: false,
        decision: null,
        reviewId: null,
        providerUpgradeRequired: false,
        availableProviderProfiles: [],
        noHigherQualityProviderConfigured: false,
      });

      const listResult = await requestJson(harness.baseUrl, "/missions");
      assert.strictEqual(listResult.response.status, 200);
      assert.strictEqual(listResult.body.ok, true);
      assert.strictEqual(listResult.body.data.missions.length, 1);
    } finally {
      await harness.close();
    }
  });

  await withLocalMockOverride(async () => {
    const harness = await createApiHarness();
    try {
      const createResult = await requestJson(harness.baseUrl, "/missions", {
        method: "POST",
        body: JSON.stringify({
          childId: "marcus_demo",
          requestedSkill: "brush_hair",
          requestedBy: "caregiver",
          priority: 1,
          metadata: {
            source: "regen_api_test",
          },
        }),
      });
      const missionId = createResult.body.data.missionId;
      await requestJson(harness.baseUrl, `/missions/${missionId}/run`, {
        method: "POST",
        body: JSON.stringify({}),
      });
      const inspectResult = await requestJson(harness.baseUrl, `/missions/${missionId}/inspect`);
      const providerExecutionResultId =
        inspectResult.body.data.providerExecutionDiagnostics.providerExecutionResultId;

      const reviewCreateResult = await requestJson(
        harness.baseUrl,
        `/missions/${missionId}/reviews`,
        {
          method: "POST",
          body: JSON.stringify({
            providerExecutionResultId,
            reviewerId: "michel_local",
            reviewerRole: "developer",
            decision: "REGENERATE",
            reasons: ["quality_below_target"],
            notes: "",
          }),
        }
      );
      assert.strictEqual(reviewCreateResult.response.status, 201);

      const inspectAfterReview = await requestJson(harness.baseUrl, `/missions/${missionId}/inspect`);
      assert.strictEqual(inspectAfterReview.body.data.regeneration.actionable, true);
      assert.strictEqual(inspectAfterReview.body.data.regeneration.decision, "REGENERATE");

      const regenResult = await requestJson(
        harness.baseUrl,
        `/missions/${missionId}/regenerate`,
        {
          method: "POST",
          body: JSON.stringify({
            reviewId: reviewCreateResult.body.data.reviewId,
            requestedBy: "michel_local",
          }),
        }
      );
      assert.strictEqual(regenResult.response.status, 200);
      assert.strictEqual(regenResult.body.ok, true);
      assert.notStrictEqual(regenResult.body.data.newMissionId, missionId);
      assert.strictEqual(regenResult.body.data.originalMissionId, missionId);
      assert.strictEqual(regenResult.body.data.rootMissionId, missionId);
      assert.strictEqual(regenResult.body.data.regenerationAttempt, 1);
      assert.strictEqual(regenResult.body.data.status, "COMPLETED");

      const regeneratedInspect = await requestJson(
        harness.baseUrl,
        `/missions/${regenResult.body.data.newMissionId}/inspect`
      );
      assert.strictEqual(regeneratedInspect.response.status, 200);
      assert.strictEqual(regeneratedInspect.body.data.lineage.parentMissionId, missionId);
      assert.strictEqual(regeneratedInspect.body.data.lineage.rootMissionId, missionId);
      assert.strictEqual(regeneratedInspect.body.data.lineage.regenerationAttempt, 1);
      assert.deepStrictEqual(regeneratedInspect.body.data.humanReview, {
        reviewed: false,
        officialAssetEligible: false,
        publicationStatus: "NOT_REVIEWED",
      });

      const originalInspect = await requestJson(harness.baseUrl, `/missions/${missionId}/inspect`);
      assert.strictEqual(originalInspect.body.data.lineage.children.length, 1);
      assert.strictEqual(
        originalInspect.body.data.lineage.children[0].missionId,
        regenResult.body.data.newMissionId
      );
    } finally {
      await harness.close();
    }
  });

  await withLocalMockOverride(async () => {
    const harness = await createApiHarness();
    try {
      const createResult = await requestJson(harness.baseUrl, "/missions", {
        method: "POST",
        body: JSON.stringify({
          childId: "marcus_demo",
          requestedSkill: "brush_hair",
          requestedBy: "caregiver",
          priority: 1,
          metadata: {
            source: "regen_upgrade_api_test",
          },
        }),
      });
      const missionId = createResult.body.data.missionId;
      await requestJson(harness.baseUrl, `/missions/${missionId}/run`, {
        method: "POST",
        body: JSON.stringify({}),
      });
      const inspectResult = await requestJson(harness.baseUrl, `/missions/${missionId}/inspect`);
      const providerExecutionResultId =
        inspectResult.body.data.providerExecutionDiagnostics.providerExecutionResultId;

      await requestJson(harness.baseUrl, `/missions/${missionId}/reviews`, {
        method: "POST",
        body: JSON.stringify({
          providerExecutionResultId,
          reviewerId: "michel_local",
          reviewerRole: "developer",
          decision: "PROVIDER_UPGRADE_REQUIRED",
          reasons: ["provider_quality_insufficient"],
          notes: "",
        }),
      });

      const inspectAfterReview = await requestJson(harness.baseUrl, `/missions/${missionId}/inspect`);
      assert.strictEqual(inspectAfterReview.body.data.regeneration.actionable, true);
      assert.strictEqual(inspectAfterReview.body.data.regeneration.providerUpgradeRequired, true);
      assert.deepStrictEqual(
        inspectAfterReview.body.data.regeneration.availableProviderProfiles,
        []
      );
      assert.strictEqual(
        inspectAfterReview.body.data.regeneration.noHigherQualityProviderConfigured,
        true
      );

      const regenResult = await requestJson(
        harness.baseUrl,
        `/missions/${missionId}/regenerate`,
        {
          method: "POST",
          body: JSON.stringify({
            requestedBy: "michel_local",
          }),
        }
      );
      assert.strictEqual(regenResult.response.status, 409);
      assert.strictEqual(regenResult.body.ok, false);
      assert.strictEqual(regenResult.body.error.code, "UPGRADED_PROVIDER_NOT_AVAILABLE");
    } finally {
      await harness.close();
    }
  });

  await withLocalMockOverride(async () => {
    const harness = await createApiHarness();
    try {
      const invalidResult = await requestJson(harness.baseUrl, "/missions", {
        method: "POST",
        body: JSON.stringify({
          childId: "",
          requestedSkill: "brush_hair",
          requestedBy: "caregiver",
        }),
      });
      assert.strictEqual(invalidResult.response.status, 400);
      assert.strictEqual(invalidResult.body.ok, false);
      assert.strictEqual(invalidResult.body.error.code, "INVALID_REQUEST");
    } finally {
      await harness.close();
    }
  });

  await withLocalMockOverride(async () => {
    const harness = await createApiHarness();
    try {
      const unknownSkillResult = await requestJson(harness.baseUrl, "/missions", {
        method: "POST",
        body: JSON.stringify({
          childId: "marcus_demo",
          requestedSkill: "tie_a_tie",
          requestedBy: "caregiver",
        }),
      });
      assert.strictEqual(unknownSkillResult.response.status, 400);
      assert.strictEqual(unknownSkillResult.body.ok, false);
      assert.strictEqual(unknownSkillResult.body.error.code, "UNKNOWN_SKILL");
    } finally {
      await harness.close();
    }
  });

  await withLocalMockOverride(async () => {
    const harness = await createApiHarness();
    try {
      const contaminationResult = await requestJson(harness.baseUrl, "/missions", {
        method: "POST",
        body: JSON.stringify({
          childId: "marcus_demo",
          requestedSkill: "brush_hair",
          requestedBy: "caregiver",
          metadata: {
            prompt: "use openai provider please",
          },
        }),
      });
      assert.strictEqual(contaminationResult.response.status, 400);
      assert.strictEqual(contaminationResult.body.ok, false);
      assert.strictEqual(contaminationResult.body.error.code, "PROVIDER_CONTAMINATION");
    } finally {
      await harness.close();
    }
  });

  await withLocalMockOverride(async () => {
    const harness = await createApiHarness();
    try {
      const notFoundResult = await requestJson(harness.baseUrl, "/missions/missing_mission");
      assert.strictEqual(notFoundResult.response.status, 404);
      assert.strictEqual(notFoundResult.body.ok, false);
      assert.strictEqual(notFoundResult.body.error.code, "NOT_FOUND");

      const inspectNotFoundResult = await requestJson(harness.baseUrl, "/missions/missing_mission/inspect");
      assert.strictEqual(inspectNotFoundResult.response.status, 404);
      assert.strictEqual(inspectNotFoundResult.body.ok, false);
      assert.strictEqual(inspectNotFoundResult.body.error.code, "NOT_FOUND");
    } finally {
      await harness.close();
    }
  });

  await withLocalMockOverride(async () => {
    const harness = await createApiHarness();
    try {
      const createResult = await requestJson(harness.baseUrl, "/missions", {
        method: "POST",
        body: JSON.stringify({
          childId: "marcus_demo",
          requestedSkill: "brush_hair",
          requestedBy: "caregiver",
        }),
      });
      assert.strictEqual(createResult.response.status, 201);
      const executionFiles = fs.readdirSync(
        path.join(harness.tempRoot, "provider-adapters", "executions"),
        { withFileTypes: true }
      );
      assert.strictEqual(executionFiles.length, 0);

      const inspectResult = await requestJson(harness.baseUrl, `/missions/${createResult.body.data.missionId}/inspect`);
      assert.strictEqual(inspectResult.response.status, 200);
      assert.strictEqual(inspectResult.body.ok, true);
      assert.strictEqual(inspectResult.body.data.status, "QUEUED");
      assert.strictEqual(inspectResult.body.data.lessonVisualSequence, null);
      assert.deepStrictEqual(inspectResult.body.data.generatedImage, {
        available: false,
        reason: "no_provider_image_data",
      });
      assert.strictEqual(inspectResult.body.data.qualityAssessment, null);
      assert.deepStrictEqual(inspectResult.body.data.humanReview, {
        reviewed: false,
        officialAssetEligible: false,
        publicationStatus: "NOT_REVIEWED",
      });
      const executionFilesAfterInspect = fs.readdirSync(
        path.join(harness.tempRoot, "provider-adapters", "executions"),
        { withFileTypes: true }
      );
      assert.strictEqual(executionFilesAfterInspect.length, 0);
    } finally {
      await harness.close();
    }
  });

  const previousOverride = process.env.ADAPTER_OVERRIDE;
  try {
    process.env.ADAPTER_OVERRIDE = "openai_image";
    const harness = await createApiHarnessWithOptions({
      openAiAdapterEnabled: true,
      openAiApiKey: "test-key",
      fetchImpl: async () => ({
        ok: true,
        status: 200,
        async json() {
          return {
            created: 1780000000,
            data: [
              {
                b64_json: Buffer.from("fake-openai-image").toString("base64"),
              },
            ],
          };
        },
      }),
    });
    try {
      const createResult = await requestJson(harness.baseUrl, "/missions", {
        method: "POST",
        body: JSON.stringify({
          childId: "marcus_demo",
          requestedSkill: "brush_hair",
          requestedBy: "caregiver",
        }),
      });
      const missionId = createResult.body.data.missionId;
      const runResult = await requestJson(harness.baseUrl, `/missions/${missionId}/run`, {
        method: "POST",
        body: JSON.stringify({}),
      });
      assert.strictEqual(runResult.response.status, 200);
      assert.strictEqual(runResult.body.data.executionMode, "openai_image_v1");
      assert.strictEqual(runResult.body.data.executionModeSource, "ProviderExecutionResult");

      const inspectResult = await requestJson(harness.baseUrl, `/missions/${missionId}/inspect`);
      assert.strictEqual(inspectResult.response.status, 200);
      assert.strictEqual(inspectResult.body.ok, true);
      assert.strictEqual(inspectResult.body.data.executionModeSource, "ProviderExecutionResult");
      assert.deepStrictEqual(inspectResult.body.data.generatedImage, {
        available: true,
        format: "png",
        encoding: "hex",
        data: Buffer.from("fake-openai-image").toString("hex"),
        sourceArtifact: "ProviderExecutionResult",
        kind: "environment_image",
        containsMascotReference: false,
        providerExecutionMode: "openai_image_v1",
      });
      assert.deepStrictEqual(inspectResult.body.data.qualityAssessment, {
        qualityStatus: "rejected",
        providerQualityTier: "production",
        identityConfidence: 0.1,
        educationalConfidence: 0.3,
        sceneCompleteness: 0.6,
        providerConfidence: 0.95,
        requiresHumanReview: false,
        recommendedAction: "regenerate",
        flags: ["not_a_scene_image"],
      });
      assert.deepStrictEqual(inspectResult.body.data.humanReview, {
        reviewed: false,
        officialAssetEligible: false,
        publicationStatus: "NOT_REVIEWED",
      });
      assert.deepStrictEqual(inspectResult.body.data.providerExecutionDiagnostics, {
        providerExecutionResultId: inspectResult.body.data.providerExecutionDiagnostics.providerExecutionResultId,
        executionMode: "openai_image_v1",
        kind: "environment_image",
        containsMascotReference: false,
      });
    } finally {
      await harness.close();
    }
  } finally {
    if (previousOverride == null) {
      delete process.env.ADAPTER_OVERRIDE;
    } else {
      process.env.ADAPTER_OVERRIDE = previousOverride;
    }
  }

  await withLocalMockOverride(async () => {
    const harness = await createApiHarness();
    try {
      const nullIdentity = await requestJson(harness.baseUrl, "/missions", {
        method: "POST",
        body: JSON.stringify({
          childId: "null_identity_child",
          requestedSkill: "brush_hair",
          requestedBy: "caregiver",
          learnerVisualIdentity: null,
        }),
      });
      assert.strictEqual(nullIdentity.response.status, 201);
      assert.strictEqual(nullIdentity.body.ok, true);
      assert.strictEqual(
        harness.missionRuntimeService.getMission(nullIdentity.body.data.missionId)
          .learnerVisualIdentity.childId,
        "null_identity_child"
      );

      for (const [childId, learnerVisualIdentity, expectedType, expectedArray] of [
        ["string_identity_child", "invalid", "string", false],
        ["array_identity_child", [], "object", true],
      ]) {
        const invalidShape = await requestJson(harness.baseUrl, "/missions", {
          method: "POST",
          body: JSON.stringify({
            childId,
            requestedSkill: "brush_hair",
            requestedBy: "caregiver",
            learnerVisualIdentity,
          }),
        });
        assert.strictEqual(invalidShape.response.status, 400);
        assert.strictEqual(invalidShape.body.ok, false);
        assert.strictEqual(invalidShape.body.error.message, "learnerVisualIdentity must be a plain object");
        assert.strictEqual(invalidShape.body.error.details.boundary, "POST /missions requestValidation");
        assert.strictEqual(invalidShape.body.error.details.valueType, expectedType);
        assert.strictEqual(invalidShape.body.error.details.isArray, expectedArray);
        assert.strictEqual(invalidShape.body.error.details.contractVersionPresent, false);
      }

      const mismatchedIdentity = await requestJson(harness.baseUrl, "/missions", {
        method: "POST",
        body: JSON.stringify({
          childId: "mission_child",
          requestedSkill: "brush_hair",
          requestedBy: "caregiver",
          learnerVisualIdentity: buildDefaultLearnerVisualIdentityContract("different_child"),
        }),
      });
      assert.strictEqual(mismatchedIdentity.response.status, 400);
      assert.match(
        mismatchedIdentity.body.error.message,
        /learnerVisualIdentity\.childId must match mission\.childId/
      );
    } finally {
      await harness.close();
    }
  });

  const previousSceneOverride = process.env.ADAPTER_OVERRIDE;
  try {
    process.env.ADAPTER_OVERRIDE = "openai_scene_image";
    const requestedUrls = [];
    const harness = await createApiHarnessWithOptions({
      openAiAdapterEnabled: true,
      openAiApiKey: "test-key",
      fetchImpl: async (url) => {
        requestedUrls.push(String(url));
        return {
          ok: true,
          status: 200,
          async json() {
            return {
              created: 1780000000,
              data: [
                {
                  b64_json: Buffer.from("fake-openai-scene-image").toString("base64"),
                },
              ],
            };
          },
        };
      },
    });
    try {
      const missionsRoot = harness.missionRuntimeService._internal.missionRepository._internal.missionsRoot;
      const legacyMission = {
        missionId: "legacy_device_mission_before_phase_2_10",
        childId: "legacy_device_child",
        requestedSkill: "brush_hair",
        requestedBy: "caregiver",
        status: "COMPLETED",
        createdAt: "2026-08-29T00:00:00.000Z",
        updatedAt: "2026-08-29T00:01:00.000Z",
        pipelineRunId: null,
        artifacts: [],
        timeline: [],
        qualityStatus: "PENDING",
        retryCount: 0,
        metadata: {},
      };
      fs.writeFileSync(
        path.join(missionsRoot, `${legacyMission.missionId}.json`),
        `${JSON.stringify(legacyMission, null, 2)}\n`
      );

      async function unwrapRequest(pathname, options) {
        const result = await requestJson(harness.baseUrl, pathname, options);
        if (!result.body.ok) {
          throw new Error(result.body.error?.message || `Request failed: ${pathname}`);
        }
        return result.body.data;
      }

      const lessonResult = await createProductionLesson(
        {
          childId: "selected_michel_child",
          requestText: "Teach my child how to brush hair.",
          requestedBy: "caregiver",
        },
        {
          createMission(input) {
            assert.strictEqual(typeof input.learnerVisualIdentity, "object");
            assert.strictEqual(Array.isArray(input.learnerVisualIdentity), false);
            assert.deepStrictEqual(
              JSON.parse(JSON.stringify(input.learnerVisualIdentity)),
              input.learnerVisualIdentity
            );
            return unwrapRequest("/missions", {
              method: "POST",
              body: JSON.stringify(input),
            });
          },
          runMission(missionId) {
            return unwrapRequest(`/missions/${missionId}/run`, {
              method: "POST",
              body: JSON.stringify({}),
            });
          },
          inspectMission(missionId) {
            return unwrapRequest(`/missions/${missionId}/inspect`);
          },
        }
      );
      const missionId = lessonResult.missionId;
      assert.strictEqual(lessonResult.runResult.status, "COMPLETED");
      assert.strictEqual(lessonResult.runResult.executionMode, "openai_scene_image_v1");
      assert.strictEqual(lessonResult.runResult.executionModeSource, "ProviderExecutionResult");
      assert.strictEqual(lessonResult.sceneOutputs.length, 6);
      assert.strictEqual(lessonResult.learningEpisodeTimeline.scenes.length, 6);
      assert.strictEqual(requestedUrls.length, 6);
      assert(requestedUrls.every((url) => url.endsWith("/v1/images/edits")));

      const mission = harness.missionRuntimeService.getMission(missionId);
      assert.strictEqual(
        mission.metadata.selectedProviderProfileId,
        "provider_profile_openai_lesson_integrated_scene_v1"
      );
      assert.strictEqual(
        mission.learnerVisualIdentity.learnerContinuityId,
        "learner_continuity_generic_stylized_child_v1"
      );

      const inspectResult = await requestJson(harness.baseUrl, `/missions/${missionId}/inspect`);
      assert.strictEqual(inspectResult.response.status, 200);
      assert.strictEqual(inspectResult.body.ok, true);
      assert.strictEqual(inspectResult.body.data.executionModeSource, "ProviderExecutionResult");
      assert.deepStrictEqual(inspectResult.body.data.generatedImage, {
        available: true,
        format: "png",
        encoding: "hex",
        data: Buffer.from("fake-openai-scene-image").toString("hex"),
        sourceArtifact: "ProviderExecutionResult",
        kind: "scene_image",
        containsMascotReference: true,
        providerExecutionMode: "openai_scene_image_v1",
      });
      assert.strictEqual(inspectResult.body.data.sceneOutputs.length, 6);
      assert.strictEqual(inspectResult.body.data.learningEpisodeTimeline.scenes.length, 6);
      assert.deepStrictEqual(
        inspectResult.body.data.sceneOutputs.map((entry) => entry.sceneOrder),
        [1, 2, 3, 4, 5, 6]
      );
      assert.strictEqual(new Set(inspectResult.body.data.sceneOutputs.map((entry) => entry.sceneId)).size, 6);
      assert(inspectResult.body.data.sceneOutputs.every(
        (entry) => entry.encoding === "hex" && entry.kind === "scene_image"
      ));
      assert.deepStrictEqual(
        inspectResult.body.data.sceneOutputs.map((entry) => entry.narration),
        [
          "This is my hairbrush!",
          "Let's pick it up.",
          "Put the brush up here.",
          "Brush down... nice and gentle.",
          "Let's look in the mirror.",
          "All done! Great job!",
        ].map((text) => ({
          narratorIdentity: "yimma",
          text,
          language: "en",
          source: "brush_hair_yimma_led_episode_v1",
          delivery: { rate: 0.9, pitch: 1 },
        }))
      );
      const serializedApiResponse = JSON.stringify(inspectResult.body).toLowerCase();
      assert.strictEqual(serializedApiResponse.includes("bearer"), false);
      assert.strictEqual(serializedApiResponse.includes("authorization"), false);
      assert.strictEqual(serializedApiResponse.includes("test_secret"), false);

      const providerExecutionResultId = mission.metadata.providerExecutionResultId;
      const providerResultPath = harness.missionRuntimeService._internal
        .providerAdapterInterface._internal.getExecutionPath(providerExecutionResultId);
      const providerResult = JSON.parse(fs.readFileSync(providerResultPath, "utf8"));
      const serializedPersistedResult = JSON.stringify(providerResult).toLowerCase();
      assert.strictEqual(serializedPersistedResult.includes("bearer"), false);
      assert.strictEqual(serializedPersistedResult.includes("authorization"), false);
      assert.strictEqual(serializedPersistedResult.includes("test_secret"), false);
      assert.ok(providerResult.mediaOutputs.every((output) => output.encoding === "hex"));
      const preparations = providerResult.providerMetadata.scenePreparations;
      assert.strictEqual(preparations.length, 6);
      assert(preparations.every((entry) => entry.narrationLanguage === "en"));
      assert(preparations.every((entry) =>
        entry.narrationDelivery.rate === 0.9 && entry.narrationDelivery.pitch === 1
      ));
      assert.deepStrictEqual(preparations.map((entry) => entry.requestedSemantics), [
        { action: "point_right", expression: "encouraging" },
        { action: "pick_up_object", expression: "focused" },
        { action: "brush_hair", expression: "focused" },
        { action: "brush_hair", expression: "encouraging" },
        { action: "look_right", expression: "calm" },
        { action: "celebrate", expression: "celebrating" },
      ]);
      assert.deepStrictEqual(preparations.map((entry) => entry.referenceIds), [
        ["canonical_yimma_canonical_identity_sheet_v1"],
        ["canonical_yimma_canonical_identity_sheet_v1"],
        ["canonical_yimma_canonical_identity_sheet_v1"],
        ["canonical_yimma_canonical_identity_sheet_v1"],
        ["canonical_yimma_canonical_identity_sheet_v1"],
        ["canonical_yimma_canonical_identity_sheet_v1"],
      ]);
      assert(preparations.every((entry) => entry.referenceImageCount === 1));
      assert(preparations.every((entry) => entry.providerRoleEnforcement === "prompt_only"));
      assert(preparations.every((entry) => entry.implementationVersion === "yimma_canonical_identity_sheet_v1"));
      assert(preparations.every((entry) => entry.actionGuideEligibility === "rejected"));
      assert(preparations.every(
        (entry) => entry.actionGuideRejectionReason === "ACTION_CANDIDATE_NOT_EXPLICITLY_IDENTITY_SAFE"
      ));
      assert(preparations.every((entry) => entry.yimmaCanonicalId === "canonical_yimma_canonical_identity_sheet_v1"));
      assert(preparations.every((entry) => entry.identitySheetAssetId === "canonical_yimma_canonical_identity_sheet_v1"));
      assert(preparations.every((entry) => entry.identitySheetSha256 === "03844f1a1142ab0e3fc488728d9c03b879b4f88a705c80ea9eda6d2d335470c7"));
      assert.deepStrictEqual(preparations.map((entry) => entry.demonstrationTarget), [
        "hairbrush",
        "hairbrush",
        "yimma_head",
        "yimma_head",
        "mirror",
        "hairbrush",
      ]);
      assert.deepStrictEqual(preparations.map((entry) => entry.demonstrationRegion), [
        null,
        null,
        "yimma_head",
        "yimma_head",
        null,
        null,
      ]);
      assert(preparations.every(
        (entry) => entry.instructionalModelImplementationVersion === "phase_2_18a_yimma_led_teaching_episode_v1"
      ));
      assert(preparations.every(
        (entry) => entry.yimmaInstructionalRole === "instructor" &&
          entry.helperInstructionalRole == null &&
          entry.narratorIdentity === "yimma"
      ));
      assert(preparations.slice(1, 4).every(
        (entry) => entry.brushOwnership.owner === "yimma" &&
          entry.brushOwnership.usedBy === "yimma" &&
          entry.actionOwner === "yimma"
      ));
      assert(preparations.every(
        (entry) => entry.effectivePrompt.includes("Yimma is the only teaching character") &&
          entry.effectivePrompt.includes("Do not add a child, learner avatar, helper") &&
          entry.effectivePrompt.includes("do not embed text")
      ));
      assert.strictEqual(JSON.stringify(preparations.map((entry) => entry.activeInstructionalObjects)).includes("hair_practice_model"), false);
      assert(preparations.every((entry) => entry.effectivePrompt.includes("Text-only expression instruction")));
      assert(preparations.every((entry) => entry.learnerContinuityId == null));
      assert(preparations.every((entry) => entry.learnerReferenceRole == null));
      assert(preparations.every(
        (entry) => entry.providerProfileId === "provider_profile_openai_lesson_integrated_scene_v1"
      ));
      assert(preparations.every(
        (entry) => entry.learnerContinuityImplementationVersion == null
      ));
      assert.deepStrictEqual(inspectResult.body.data.qualityAssessment, {
        qualityStatus: "production_candidate",
        providerQualityTier: "production",
        identityConfidence: 0.8,
        educationalConfidence: 0.81,
        sceneCompleteness: 0.9,
        providerConfidence: 0.95,
        requiresHumanReview: true,
        recommendedAction: "review_before_publish",
        flags: [],
      });
      assert.deepStrictEqual(inspectResult.body.data.humanReview, {
        reviewed: false,
        officialAssetEligible: false,
        publicationStatus: "NOT_REVIEWED",
      });
      assert.deepStrictEqual(inspectResult.body.data.providerExecutionDiagnostics, {
        providerExecutionResultId: inspectResult.body.data.providerExecutionDiagnostics.providerExecutionResultId,
        executionMode: "openai_scene_image_v1",
        kind: "scene_image",
        containsMascotReference: true,
      });

      const providerExecutionFilesBeforeReview = fs.readdirSync(
        path.join(harness.tempRoot, "provider-adapters", "executions"),
        { withFileTypes: true }
      ).length;
      const reviewCreateResult = await requestJson(
        harness.baseUrl,
        `/missions/${missionId}/reviews`,
        {
          method: "POST",
          body: JSON.stringify({
            providerExecutionResultId:
              inspectResult.body.data.providerExecutionDiagnostics.providerExecutionResultId,
            reviewerId: "michel_local",
            reviewerRole: "developer",
            decision: "REJECTED",
            reasons: ["mascot_identity_drift", "quality_below_target"],
          }),
        }
      );
      assert.strictEqual(reviewCreateResult.response.status, 201);
      const providerExecutionFilesAfterReview = fs.readdirSync(
        path.join(harness.tempRoot, "provider-adapters", "executions"),
        { withFileTypes: true }
      ).length;
      assert.strictEqual(providerExecutionFilesAfterReview, providerExecutionFilesBeforeReview);

      const inspectAfterReview = await requestJson(harness.baseUrl, `/missions/${missionId}/inspect`);
      assert.deepStrictEqual(inspectAfterReview.body.data.humanReview, {
        reviewed: true,
        reviewId: reviewCreateResult.body.data.reviewId,
        decision: "REJECTED",
        reasons: ["mascot_identity_drift", "quality_below_target"],
        officialAssetEligible: false,
        publicationStatus: "REJECTED",
      });
    } finally {
      await harness.close();
    }
  } finally {
    if (previousSceneOverride == null) {
      delete process.env.ADAPTER_OVERRIDE;
    } else {
      process.env.ADAPTER_OVERRIDE = previousSceneOverride;
    }
  }
}

module.exports = {
  runYimmaOsApiTests,
};

if (require.main === module) {
  runYimmaOsApiTests()
    .then(() => {
      console.log("Yimma OS API tests PASS");
    })
    .catch((error) => {
      console.error("Yimma OS API tests FAIL");
      console.error(error instanceof Error ? error.stack || error.message : error);
      process.exit(1);
    });
}
