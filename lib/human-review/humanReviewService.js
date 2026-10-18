"use strict";

const fs = require("fs");
const path = require("path");
const { createReviewRepository } = require("./reviewRepository");
const { validateReviewInput } = require("./reviewValidation");
const { deriveAssetEligibility } = require("./reviewDecisionEngine");
const { PUBLICATION_STATUSES, REVIEW_DECISIONS } = require("./reviewTypes");

function clone(value) {
  return value == null ? value : JSON.parse(JSON.stringify(value));
}

function createHumanReviewService(options = {}) {
  const missionRuntimeService = options.missionRuntimeService || null;
  const defaultDataRoot =
    missionRuntimeService?._internal?.dataRoot != null
      ? path.join(path.dirname(missionRuntimeService._internal.dataRoot), "human-review", "reviews")
      : path.join(process.cwd(), "data", "human-review", "reviews");
  const reviewRepository =
    options.reviewRepository || createReviewRepository({ dataRoot: options.dataRoot || defaultDataRoot });

  function getMission(missionId) {
    if (!missionRuntimeService || typeof missionRuntimeService.getMission !== "function") {
      throw new Error("Mission Runtime service is required for human review.");
    }
    return missionRuntimeService.getMission(missionId);
  }

  function readProviderExecutionResult(providerExecutionResultId) {
    const executionPath =
      missionRuntimeService?._internal?.providerAdapterInterface?._internal?.getExecutionPath?.(
        providerExecutionResultId
      ) || null;
    if (!executionPath || !fs.existsSync(executionPath)) {
      throw new Error(`ProviderExecutionResult not found: ${providerExecutionResultId}`);
    }
    return JSON.parse(fs.readFileSync(executionPath, "utf8"));
  }

  function buildAssetSnapshot(providerExecutionResult) {
    const firstMedia = Array.isArray(providerExecutionResult.mediaOutputs)
      ? providerExecutionResult.mediaOutputs[0] || null
      : null;
    return {
      providerExecutionResultId: providerExecutionResult.providerExecutionResultId,
      executionMode: providerExecutionResult.providerMetadata?.executionMode || null,
      mediaKind: firstMedia?.kind || null,
      format: firstMedia?.format || null,
      containsMascotReference: Boolean(firstMedia?.containsMascotReference),
      mediaOutputCount: Array.isArray(providerExecutionResult.mediaOutputs)
        ? providerExecutionResult.mediaOutputs.length
        : 0,
    };
  }

  function buildHumanReviewSummary(review) {
    if (!review) {
      return {
        reviewed: false,
        officialAssetEligible: false,
        publicationStatus: PUBLICATION_STATUSES.NOT_REVIEWED,
      };
    }

    return {
      reviewed: true,
      reviewId: review.reviewId,
      decision: review.decision,
      reasons: review.reasons,
      officialAssetEligible: Boolean(review.officialAssetEligible),
      publicationStatus: review.publicationStatus,
    };
  }

  function persistReview(missionId, providerExecutionResultId, input) {
    const normalized = validateReviewInput(input);
    const mission = getMission(missionId);
    if (mission.metadata?.providerExecutionResultId !== providerExecutionResultId) {
      throw new Error(
        `providerExecutionResultId does not match mission ${missionId}`
      );
    }
    const providerExecutionResult = readProviderExecutionResult(providerExecutionResultId);
    const qualityAssessmentSnapshot = clone(providerExecutionResult.qualityAssessment || null);
    const assetSnapshot = buildAssetSnapshot(providerExecutionResult);
    const now = new Date().toISOString();
    const currentLatest = reviewRepository.getLatestReviewForMission(missionId);
    const eligibility = deriveAssetEligibility(normalized.decision, normalized.reasons);

    if (
      currentLatest &&
      currentLatest.providerExecutionResultId === providerExecutionResultId
    ) {
      const historyEntry = {
        reviewId: currentLatest.reviewId,
        decision: currentLatest.decision,
        reasons: clone(currentLatest.reasons || []),
        notes: currentLatest.notes || "",
        updatedAt: currentLatest.updatedAt || currentLatest.createdAt,
        officialAssetEligible: Boolean(currentLatest.officialAssetEligible),
        publicationStatus: currentLatest.publicationStatus,
      };
      return reviewRepository.writeReview({
        ...currentLatest,
        reviewerId: normalized.reviewerId,
        reviewerRole: normalized.reviewerRole,
        decision: normalized.decision,
        reasons: normalized.reasons,
        notes: normalized.notes,
        updatedAt: now,
        qualityAssessmentSnapshot,
        assetSnapshot,
        officialAssetEligible: eligibility.officialAssetEligible,
        publicationStatus: eligibility.publicationStatus,
        decisionHistory: [...(currentLatest.decisionHistory || []), historyEntry],
      });
    }

    const reviewId = `review_${Date.now()}`;
    return reviewRepository.writeReview({
      reviewId,
      missionId,
      providerExecutionResultId,
      reviewerId: normalized.reviewerId,
      reviewerRole: normalized.reviewerRole,
      decision: normalized.decision,
      reasons: normalized.reasons,
      notes: normalized.notes,
      createdAt: now,
      updatedAt: now,
      qualityAssessmentSnapshot,
      assetSnapshot,
      decisionHistory: [],
      officialAssetEligible: eligibility.officialAssetEligible,
      publicationStatus: eligibility.publicationStatus,
    });
  }

  function createReview(missionId, providerExecutionResultId, input) {
    return persistReview(missionId, providerExecutionResultId, input);
  }

  function approveAsset(input) {
    return persistReview(input.missionId, input.providerExecutionResultId, {
      reviewerId: input.reviewerId,
      reviewerRole: input.reviewerRole,
      decision: "APPROVED",
      reasons: input.reasons,
      notes: input.notes,
    });
  }

  function rejectAsset(input) {
    return persistReview(input.missionId, input.providerExecutionResultId, {
      reviewerId: input.reviewerId,
      reviewerRole: input.reviewerRole,
      decision: "REJECTED",
      reasons: input.reasons,
      notes: input.notes,
    });
  }

  function requestRegeneration(input) {
    return persistReview(input.missionId, input.providerExecutionResultId, {
      reviewerId: input.reviewerId,
      reviewerRole: input.reviewerRole,
      decision: "REGENERATE",
      reasons: input.reasons,
      notes: input.notes,
    });
  }

  function requireProviderUpgrade(input) {
    return persistReview(input.missionId, input.providerExecutionResultId, {
      reviewerId: input.reviewerId,
      reviewerRole: input.reviewerRole,
      decision: "PROVIDER_UPGRADE_REQUIRED",
      reasons: input.reasons,
      notes: input.notes,
    });
  }

  function getReview(reviewId) {
    return reviewRepository.getReview(reviewId);
  }

  function getLatestReviewForMission(missionId) {
    getMission(missionId);
    return reviewRepository.getLatestReviewForMission(missionId);
  }

  function getActionableReviewForMission(missionId) {
    const latest = getLatestReviewForMission(missionId);
    if (!latest) {
      return null;
    }
    return [REVIEW_DECISIONS.REGENERATE, REVIEW_DECISIONS.PROVIDER_UPGRADE_REQUIRED].includes(
      latest.decision
    )
      ? latest
      : null;
  }

  function listReviews(filters = {}) {
    return reviewRepository.listReviews(filters);
  }

  function explainReview(reviewId) {
    const review = getReview(reviewId);
    return {
      reviewId: review.reviewId,
      summary: `Review ${review.reviewId} for mission ${review.missionId} was marked ${review.decision} by ${review.reviewerRole} ${review.reviewerId}.`,
      decision: review.decision,
      reasons: review.reasons,
      publicationStatus: review.publicationStatus,
      officialAssetEligible: review.officialAssetEligible,
    };
  }

  return {
    createReview,
    getReview,
    getLatestReviewForMission,
    getActionableReviewForMission,
    listReviews,
    approveAsset,
    rejectAsset,
    requestRegeneration,
    requireProviderUpgrade,
    explainReview,
    buildHumanReviewSummary,
    _internal: {
      reviewRepository,
      missionRuntimeService,
      readProviderExecutionResult,
      buildAssetSnapshot,
    },
  };
}

module.exports = {
  createHumanReviewService,
};
