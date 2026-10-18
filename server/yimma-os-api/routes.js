"use strict";

const express = require("express");
const fs = require("fs");
const { mapSuccess, mapError } = require("./responseMapper");
const { mapServiceError } = require("./errorMapper");
const { API_VERSION } = require("./types");

function createRoutes(options = {}) {
  const router = express.Router();
  const missionRuntimeService = options.missionRuntimeService;
  const requestValidator = options.requestValidator;
  const humanReviewService = options.humanReviewService;
  const lessonProductionService = options.lessonProductionService;
  const yimmaStudioService = options.yimmaStudioService;

  function withErrorHandling(handler) {
    return async (req, res) => {
      try {
        await handler(req, res);
      } catch (error) {
        const mapped = mapServiceError(error);
        res.status(mapped.statusCode).json(mapped.body);
      }
    };
  }

  function readJsonFile(filePath) {
    return JSON.parse(fs.readFileSync(filePath, "utf8"));
  }

  function readProviderExecutionResult(mission) {
    const providerExecutionResultId = mission.metadata?.providerExecutionResultId || null;
    if (!providerExecutionResultId) {
      return null;
    }

    const providerResultPath =
      missionRuntimeService?._internal?.providerAdapterInterface?._internal?.getExecutionPath?.(
        providerExecutionResultId
      ) || null;

    if (!providerResultPath || !fs.existsSync(providerResultPath)) {
      return null;
    }

    return readJsonFile(providerResultPath);
  }

  function resolveMissionExecutionMode(mission, providerExecutionResult = null) {
    if (providerExecutionResult?.providerMetadata?.executionMode) {
      return providerExecutionResult.providerMetadata.executionMode;
    }
    if (mission.metadata?.executionMode) {
      return mission.metadata.executionMode;
    }
    if (mission.telemetry?.executionMode) {
      return mission.telemetry.executionMode;
    }
    return "local_mock";
  }

  function resolveMissionExecutionModeSource(mission, providerExecutionResult = null) {
    if (providerExecutionResult?.providerMetadata?.executionMode) {
      return "ProviderExecutionResult";
    }
    if (mission.metadata?.executionMode) {
      return "mission";
    }
    if (mission.telemetry?.executionMode) {
      return "telemetry";
    }
    return "mission fallback";
  }

  function buildGeneratedImageResponse(mission, providerExecutionResult = null) {
    const executionMode = resolveMissionExecutionMode(mission, providerExecutionResult);

    if (!providerExecutionResult) {
      return {
        available: false,
        reason:
          executionMode === "local_contract_validation"
            ? "local_mock_adapter_produces_no_image"
            : "no_provider_image_data",
      };
    }
    const firstImageOutput = Array.isArray(providerExecutionResult.mediaOutputs)
      ? providerExecutionResult.mediaOutputs.find(
          (entry) =>
            entry &&
            typeof entry === "object" &&
            typeof entry.imageData === "string" &&
            entry.imageData.length > 0
        )
      : null;

    if (!firstImageOutput) {
      return {
        available: false,
        reason:
          executionMode === "local_contract_validation"
            ? "local_mock_adapter_produces_no_image"
            : "no_provider_image_data",
      };
    }

    return {
      available: true,
      format: firstImageOutput.format || "png",
      encoding: firstImageOutput.encoding === "hex" ? "hex" : "base64",
      data: firstImageOutput.imageData,
      sourceArtifact: "ProviderExecutionResult",
      kind: firstImageOutput.kind || null,
      containsMascotReference: Boolean(firstImageOutput.containsMascotReference),
      providerExecutionMode: providerExecutionResult.providerMetadata?.executionMode || null,
    };
  }

  function buildSceneOutputsResponse(providerExecutionResult = null) {
    if (!providerExecutionResult || !Array.isArray(providerExecutionResult.mediaOutputs)) {
      return [];
    }

    const scenePreparations = Array.isArray(providerExecutionResult.providerMetadata?.scenePreparations)
      ? providerExecutionResult.providerMetadata.scenePreparations
      : [];

    return providerExecutionResult.mediaOutputs
      .map((output, index) => {
        if (!output || typeof output !== "object") {
          return null;
        }
        const sceneOrder = Number.isInteger(output.sceneOrder) ? output.sceneOrder : index + 1;
        const imageData = typeof output.imageData === "string" && output.imageData.length > 0
          ? output.imageData
          : null;
        const sceneId = typeof output.sceneId === "string" ? output.sceneId : null;
        const preparation = scenePreparations.find((entry) =>
          entry && (
            (sceneId && entry.sceneId === sceneId) ||
            (!sceneId && entry.sceneOrder === sceneOrder)
          )
        ) || null;
        const narrationText = typeof preparation?.narrationText === "string"
          ? preparation.narrationText.trim()
          : "";
        const narration = narrationText
          ? {
              narratorIdentity: preparation.narratorIdentity || null,
              text: narrationText,
              language: preparation.narrationLanguage || "en-US",
              source: preparation.narrationSource || null,
              delivery: preparation.narrationDelivery
                ? { ...preparation.narrationDelivery }
                : { rate: 0.88, pitch: 1.0 },
            }
          : null;
        return {
          sceneId,
          sceneOrder,
          sceneIndex: sceneOrder - 1,
          mediaType: typeof output.mediaType === "string" ? output.mediaType : null,
          uri: typeof output.uri === "string" ? output.uri : null,
          format: typeof output.format === "string" ? output.format : null,
          encoding: imageData ? (output.encoding === "hex" ? "hex" : "base64") : null,
          data: imageData,
          kind: typeof output.kind === "string" ? output.kind : null,
          containsMascotReference: Boolean(output.containsMascotReference),
          providerExecutionResultId: providerExecutionResult.providerExecutionResultId,
          status: providerExecutionResult.status || null,
          provenance: providerExecutionResult.provenance || null,
          narration,
        };
      })
      .filter(Boolean)
      .sort((left, right) => left.sceneOrder - right.sceneOrder);
  }

  function buildQualityAssessment(providerExecutionResult = null) {
    if (!providerExecutionResult?.qualityAssessment) {
      return null;
    }
    const assessment = providerExecutionResult.qualityAssessment;
    return {
      qualityStatus: assessment.qualityStatus,
      providerQualityTier: assessment.providerQualityTier,
      identityConfidence: assessment.identityConfidence,
      educationalConfidence: assessment.educationalConfidence,
      sceneCompleteness: assessment.sceneCompleteness,
      providerConfidence: assessment.providerConfidence,
      requiresHumanReview: assessment.requiresHumanReview,
      recommendedAction: assessment.recommendedAction,
      flags: Array.isArray(assessment.flags) ? assessment.flags : [],
    };
  }

  function buildHumanReview(missionId) {
    const review = humanReviewService?.getLatestReviewForMission?.(missionId) || null;
    if (!review) {
      return {
        reviewed: false,
        officialAssetEligible: false,
        publicationStatus: "NOT_REVIEWED",
      };
    }

    return {
      reviewed: true,
      reviewId: review.reviewId,
      decision: review.decision,
      reasons: Array.isArray(review.reasons) ? review.reasons : [],
      officialAssetEligible: Boolean(review.officialAssetEligible),
      publicationStatus: review.publicationStatus,
    };
  }

  function buildLineage(missionId) {
    return missionRuntimeService?.getMissionLineage?.(missionId) || {
      rootMissionId: missionId,
      parentMissionId: null,
      regenerationAttempt: 0,
      children: [],
    };
  }

  function buildRegenerationOptions(missionId, mission) {
    const actionableReview = humanReviewService?.getActionableReviewForMission?.(missionId) || null;
    if (!actionableReview) {
      return {
        actionable: false,
        decision: null,
        reviewId: null,
        providerUpgradeRequired: false,
        availableProviderProfiles: [],
        noHigherQualityProviderConfigured: false,
      };
    }
    const originalProviderProfileId = mission.metadata?.selectedProviderProfileId || null;
    const providerUpgradeRequired = actionableReview.decision === "PROVIDER_UPGRADE_REQUIRED";
    const availableProviderProfiles = providerUpgradeRequired
      ? missionRuntimeService?.listAvailableRegenerationProviderProfiles?.(missionId, {
          originalProviderProfileId,
          requireHigherQualityThanProfileId: originalProviderProfileId,
        }) || []
      : [];
    return {
      actionable: true,
      decision: actionableReview.decision,
      reviewId: actionableReview.reviewId,
      providerUpgradeRequired,
      availableProviderProfiles,
      noHigherQualityProviderConfigured:
        providerUpgradeRequired && availableProviderProfiles.length === 0,
    };
  }

  async function buildLessonVisualSequence(mission) {
    if (!lessonProductionService || !mission.pipelineRunId) {
      return null;
    }

    const pipelineRun = missionRuntimeService?._internal?.pipelineOrchestrator?.getPipelineRun?.(
      mission.pipelineRunId
    );
    if (!pipelineRun?.artifacts?.developmentSnapshot || !pipelineRun?.artifacts?.growthPlan) {
      return null;
    }

    return lessonProductionService.composeLessonVisualSequence({
      missionId: mission.missionId,
      childId: pipelineRun.artifacts.developmentSnapshot.childId || mission.childId,
      skillId: mission.requestedSkill,
      developmentSnapshot: pipelineRun.artifacts.developmentSnapshot,
      growthPlan: pipelineRun.artifacts.growthPlan,
      sessionConstraints: {
        requireRequestedSkill: true,
      },
      runtimeContext: {
        missionId: mission.missionId,
        pipelineRunId: mission.pipelineRunId,
      },
    });
  }

  router.get(
    "/health",
    withErrorHandling(async (req, res) => {
      res.json(
        mapSuccess({
          status: "ok",
          apiVersion: API_VERSION,
          missionRuntimeAvailable: typeof missionRuntimeService.runMissionToCompletion === "function",
        })
      );
    })
  );

  router.post(
    "/studio/lessons/build",
    withErrorHandling(async (req, res) => {
      const input = requestValidator.validateStudioBuildRequest(req.body || {});
      const result = yimmaStudioService.buildTrainingLesson(input, {
        format: "mp4",
        width: 1920,
        height: 1080,
        frameRate: 30,
        outputPath: "output/yimma-studio/brush_hair_basic.mp4",
      });
      res.json(
        mapSuccess({
          lessonPlan: result.lessonPlan,
          resolvedLesson: result.resolvedLesson,
          renderManifest: result.renderManifest,
          productionStatus: result.productionStatus,
          animationPlan: result.animationPlan,
          narrationPlan: result.narrationPlan,
          rendererDryRun: result.renderer.dryRunReport,
        })
      );
    })
  );

  router.post(
    "/missions",
    withErrorHandling(async (req, res) => {
      const missionInput = requestValidator.validateMissionCreateRequest(req.body);
      const created = missionRuntimeService.createMission(missionInput);
      const queued = missionRuntimeService.queueMission(created.missionId, {
        priority: missionInput.priority,
      });
      res.status(201).json(
        mapSuccess({
          missionId: queued.missionId,
          status: queued.status,
        })
      );
    })
  );

  router.post(
    "/missions/:missionId/run",
    withErrorHandling(async (req, res) => {
      const missionId = requestValidator.validateMissionId(req.params.missionId);
      const mission = missionRuntimeService.getMission(missionId);
      let result;

      if (mission.status === "COMPLETED") {
        result = {
          mission,
        };
      } else {
        if (mission.status === "CREATED") {
          missionRuntimeService.queueMission(missionId, {
            priority: mission.metadata?.priority,
          });
        }
        const currentMission = missionRuntimeService.getMission(missionId);
        if (currentMission.status !== "QUEUED") {
          throw new Error(`Mission cannot be run from state ${currentMission.status}`);
        }

        const pipelineRun = missionRuntimeService.runPipeline(missionId, {});
        const planning = missionRuntimeService.runProviderPlanning(
          missionId,
          pipelineRun.pipelineResult.artifacts.renderPlan,
          pipelineRun.pipelineResult.artifacts.renderRequest,
          {}
        );
        await missionRuntimeService.executeProviderPlan(
          missionId,
          planning.providerExecutionPlan,
          pipelineRun.pipelineResult.artifacts.renderRequest,
          {}
        );
        missionRuntimeService.approveMission(missionId, {
          autoApproved: true,
          reason: "local_mock_provider_execution_complete",
        });
        const completed = missionRuntimeService.completeMission(missionId, {
          reason: "local_api_run",
        });
        result = {
          mission: completed,
          pipelineRunId: pipelineRun.pipelineResult.runId,
        };
      }

      const current = missionRuntimeService.getMission(missionId);
      const providerExecutionResult = readProviderExecutionResult(current);
      res.json(
        mapSuccess({
          missionId: current.missionId,
          status: current.status,
          pipelineRunId: result.pipelineRunId || current.pipelineRunId || null,
          artifactCount: (current.artifacts || []).length,
          executionMode: resolveMissionExecutionMode(current, providerExecutionResult),
          executionModeSource: resolveMissionExecutionModeSource(current, providerExecutionResult),
        })
      );
    })
  );

  router.get(
    "/missions/:missionId",
    withErrorHandling(async (req, res) => {
      const missionId = requestValidator.validateMissionId(req.params.missionId);
      res.json(mapSuccess(missionRuntimeService.getMission(missionId)));
    })
  );

  router.get(
    "/missions/:missionId/timeline",
    withErrorHandling(async (req, res) => {
      const missionId = requestValidator.validateMissionId(req.params.missionId);
      res.json(
        mapSuccess({
          missionId,
          timeline: missionRuntimeService.getMissionTimeline(missionId),
        })
      );
    })
  );

  router.get(
    "/missions/:missionId/explain",
    withErrorHandling(async (req, res) => {
      const missionId = requestValidator.validateMissionId(req.params.missionId);
      res.json(mapSuccess(missionRuntimeService.explainMission(missionId)));
    })
  );

  router.get(
    "/missions/:missionId/inspect",
    withErrorHandling(async (req, res) => {
      const missionId = requestValidator.validateMissionId(req.params.missionId);
      const mission = missionRuntimeService.getMission(missionId);
      const timeline = missionRuntimeService.getMissionTimeline(missionId);
      const learningEpisodeTimeline = missionRuntimeService.getLearningEpisodeTimeline?.(missionId) || null;
      const explainability = missionRuntimeService.explainMission(missionId);
      const providerExecutionResult = readProviderExecutionResult(mission);
      const generatedImage = buildGeneratedImageResponse(mission, providerExecutionResult);
      const sceneOutputs = buildSceneOutputsResponse(providerExecutionResult);
      const qualityAssessment = buildQualityAssessment(providerExecutionResult);
      const humanReview = buildHumanReview(missionId);
      const lineage = buildLineage(missionId);
      const regeneration = buildRegenerationOptions(missionId, mission);
      const executionMode = resolveMissionExecutionMode(mission, providerExecutionResult);
      const executionModeSource = resolveMissionExecutionModeSource(mission, providerExecutionResult);
      const lessonVisualSequence = await buildLessonVisualSequence(mission);
      res.json(
        mapSuccess({
          missionId: mission.missionId,
          status: mission.status,
          requestedSkill: mission.requestedSkill,
          executionMode,
          executionModeSource,
          artifactCount: Array.isArray(mission.artifacts) ? mission.artifacts.length : 0,
          timeline,
          learningEpisodeTimeline,
          artifacts: mission.artifacts || [],
          explainability,
          telemetry: mission.telemetry || {},
          pipelineSummary: mission.metadata?.lastPipelineSummary || {},
          generatedImage,
          sceneOutputs,
          qualityAssessment,
          humanReview,
          lineage,
          regeneration,
          lessonVisualSequence,
          providerExecutionDiagnostics: providerExecutionResult
            ? {
                providerExecutionResultId: providerExecutionResult.providerExecutionResultId,
                executionMode: providerExecutionResult.providerMetadata?.executionMode || null,
                kind: providerExecutionResult.mediaOutputs?.[0]?.kind || null,
                containsMascotReference: Boolean(
                  providerExecutionResult.mediaOutputs?.[0]?.containsMascotReference
                ),
              }
            : null,
        })
      );
    })
  );

  router.post(
    "/missions/:missionId/regenerate",
    withErrorHandling(async (req, res) => {
      const missionId = requestValidator.validateMissionId(req.params.missionId);
      const input = requestValidator.validateRegenerationRequest(req.body || {});
      const actionableReview =
        humanReviewService?.getActionableReviewForMission?.(missionId) || null;
      if (!actionableReview) {
        res.status(409).json(
          mapError(
            "ACTIONABLE_REVIEW_REQUIRED",
            `Mission ${missionId} requires a latest actionable human review before regeneration.`
          )
        );
        return;
      }
      try {
        const regenerated = await missionRuntimeService.regenerateMission(missionId, {
          actionableReview,
          reviewId: input.reviewId,
          providerProfileId: input.providerProfileId,
          requestedBy: input.requestedBy,
          priority: input.priority,
        });
        res.json(
          mapSuccess({
            originalMissionId: regenerated.originalMissionId,
            newMissionId: regenerated.newMissionId,
            rootMissionId: regenerated.rootMissionId,
            regenerationAttempt: regenerated.regenerationAttempt,
            status: regenerated.status,
            requestedProviderProfileId: regenerated.requestedProviderProfileId,
            selectedProviderProfileId: regenerated.selectedProviderProfileId,
          })
        );
      } catch (error) {
        if (error && typeof error === "object" && error.code) {
          const statusCode =
            error.code === "PROVIDER_PROFILE_NOT_FOUND"
              ? 404
              : error.code === "PROVIDER_PROFILE_DISABLED" ||
                  error.code === "PROVIDER_PROFILE_INCOMPATIBLE" ||
                  error.code === "PROVIDER_QUALITY_NOT_UPGRADED" ||
                  error.code === "UPGRADED_PROVIDER_NOT_AVAILABLE" ||
                  error.code === "ACTIONABLE_REVIEW_REQUIRED" ||
                  error.code === "REVIEW_MISMATCH"
                ? 409
                : error.code === "INVALID_REQUEST" || error.code === "INVALID_STATE"
                  ? 400
                  : 500;
          res.status(statusCode).json(mapError(error.code, error.message));
          return;
        }
        throw error;
      }
    })
  );

  router.post(
    "/missions/:missionId/reviews",
    withErrorHandling(async (req, res) => {
      const missionId = requestValidator.validateMissionId(req.params.missionId);
      const input = requestValidator.validateReviewRequest(req.body);
      const review = humanReviewService.createReview(
        missionId,
        input.providerExecutionResultId,
        input
      );
      res.status(201).json(
        mapSuccess({
          reviewId: review.reviewId,
          decision: review.decision,
          officialAssetEligible: review.officialAssetEligible,
          publicationStatus: review.publicationStatus,
        })
      );
    })
  );

  router.get(
    "/missions/:missionId/reviews/latest",
    withErrorHandling(async (req, res) => {
      const missionId = requestValidator.validateMissionId(req.params.missionId);
      res.json(mapSuccess(humanReviewService.getLatestReviewForMission(missionId)));
    })
  );

  router.get(
    "/reviews/:reviewId",
    withErrorHandling(async (req, res) => {
      const reviewId = requestValidator.validateReviewId(req.params.reviewId);
      res.json(mapSuccess(humanReviewService.getReview(reviewId)));
    })
  );

  router.get(
    "/reviews",
    withErrorHandling(async (req, res) => {
      const filters = requestValidator.validateReviewFilters(req.query);
      res.json(
        mapSuccess({
          reviews: humanReviewService.listReviews(filters),
        })
      );
    })
  );

  router.get(
    "/missions",
    withErrorHandling(async (req, res) => {
      res.json(
        mapSuccess({
          missions: missionRuntimeService.listMissions(),
        })
      );
    })
  );

  return router;
}

module.exports = {
  createRoutes,
};
