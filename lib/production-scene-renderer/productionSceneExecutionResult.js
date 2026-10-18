"use strict";

const crypto = require("crypto");
const { validateProductionSceneRenderResult } = require("./productionSceneResultValidation");
const { buildProductionSceneVideoMetadata } = require("./productionSceneVideoMetadata");
const { PRODUCTION_INTEGRATED_SCENE_CAPABILITY } = require("./productionSceneExecutionRequest");
const { evaluateProductionSceneQuality } = require("./productionSceneQualityGate");

function normalizeProductionSceneRenderResult(rawExecutionResult, context) {
  const completed = rawExecutionResult?.executionStatus === "COMPLETED";
  const output = completed ? rawExecutionResult.output || {} : {};
  const completedAt = context.now || new Date().toISOString();
  const seed = `${context.executionRequest.executionRequestId}:${rawExecutionResult?.executionId || completedAt}`;
  const sceneRenderResultId = `production_scene_result_${crypto.createHash("sha256").update(seed).digest("hex").slice(0, 20)}`;
  const deterministicQualityChecks = rawExecutionResult?.deterministicQualityChecks || null;
  const lineageComplete = [
    context.request.missionId,
    context.request.lessonProductionId,
    context.request.sceneId,
    context.request.sceneRenderRequestId,
    context.referencePackage.referencePackageId,
    rawExecutionResult?.executionId,
    sceneRenderResultId,
  ].every((value) => typeof value === "string" && value.length > 0);
  const deterministicQualityPassed = completed && deterministicQualityChecks?.passed === true && lineageComplete;
  const productionQuality = evaluateProductionSceneQuality({ technicalInspection: deterministicQualityChecks });
  const result = {
    contractName: "ProductionSceneRenderResult",
    schemaVersion: "1.0.0",
    sceneRenderResultId,
    requestId: context.request.sceneRenderRequestId,
    missionId: context.request.missionId,
    lessonProductionId: context.request.lessonProductionId,
    sceneId: context.request.sceneId,
    sceneIndex: context.request.sceneIndex,
    status: completed ? "COMPLETED" : "FAILED",
    providerId: context.providerProfileId,
    providerProfileId: context.providerProfileId,
    rendererMode: "production_integrated_scene_v1",
    generatedAssetPath: completed ? output.repositoryRelativePath || null : null,
    generatedAssetMimeType: completed ? output.mimeType || null : null,
    width: completed ? output.width || null : null,
    height: completed ? output.height || null : null,
    durationMs: Number.isInteger(rawExecutionResult?.durationMs) ? rawExecutionResult.durationMs : null,
    sha256: completed ? output.sha256 || null : null,
    containsYimma: false,
    containsLearner: false,
    containsRequiredObjects: false,
    detectedRequiredObjectIds: [],
    identityConfidence: null,
    actionClarityConfidence: null,
    sceneIntegrationConfidence: null,
    sensorySafetyConfidence: null,
    technicalQualityConfidence: null,
    finalFrameApprovedForReview: deterministicQualityPassed,
    humanReviewRequired: true,
    publishApproved: false,
    productionQuality,
    referencePackageId: context.referencePackage.referencePackageId,
    continuityStateId: context.request.continuity.continuityStateId,
    previousSceneRenderId: context.request.continuity.previousScene?.sceneRenderResultId || null,
    diagnostics: {
      rendererDiagnostics: context.diagnostics || [],
      qualityHandoffPending: completed,
      deterministicQualityChecks,
      lineageComplete,
      productionDirectionSummary: {
        teachingFocus: context.executionRequest.visualDirection.teachingFocus,
        visualHierarchy: context.executionRequest.visualDirection.visualHierarchy,
        cameraDirection: context.executionRequest.visualDirection.subjectFraming,
        sensoryLoad: context.executionRequest.visualDirection.sensoryLoad,
        environmentComplexity: context.executionRequest.visualDirection.environmentComplexity,
        identityAuthorities: context.executionRequest.visualDirection.identityPriority,
        requiredActionRelationships: context.executionRequest.visualDirection.actionVisibility.relationships,
        negativeVisualConstraints: context.executionRequest.visualDirection.negativeVisualConstraints,
        technicalInspection: deterministicQualityChecks,
        visualQualityEvaluationStatus: productionQuality.state,
        humanReviewStatus: "REQUIRED",
        regenerationLineage: context.request.regeneration || null,
      },
    },
    rawProviderMetadataReference: rawExecutionResult?.executionId || null,
    createdAt: context.createdAt || context.executionRequest.preparedAt,
    completedAt,
    executionTrace: {
      executionRequestId: context.executionRequest.executionRequestId,
      specificationSha256: context.executionRequest.specificationSha256,
      providerExecutionId: rawExecutionResult?.executionId || null,
    },
    providerCapabilityUsed: PRODUCTION_INTEGRATED_SCENE_CAPABILITY,
    videoReadyMetadata: buildProductionSceneVideoMetadata(context.request, context.referencePackage),
    outputLineage: {
      missionId: context.request.missionId,
      lessonProductionId: context.request.lessonProductionId,
      sceneId: context.request.sceneId,
      sceneRenderRequestId: context.request.sceneRenderRequestId,
      referencePackageId: context.referencePackage.referencePackageId,
      providerExecutionId: rawExecutionResult?.executionId || null,
      sceneRenderResultId,
      visualDirectionVersion: context.executionRequest.visualDirection.schemaVersion,
      ...(context.request.regeneration ? {
        rootSceneRenderRequestId: context.request.regeneration.rootSceneRenderRequestId,
        parentSceneRenderResultId: context.request.regeneration.parentSceneRenderResultId,
        regenerationAttempt: context.request.regeneration.regenerationAttempt,
        humanReviewDecision: context.request.regeneration.humanReviewDecision,
        humanReviewReasons: [...context.request.regeneration.humanReviewReasons],
        regenerationSpecificationId: context.request.regeneration.regenerationSpecificationId,
      } : {}),
    },
    qualityHandoff: {
      containsYimma: null,
      containsLearner: null,
      containsRequiredObjects: null,
      expectedTeachingRelationships: context.request.teachingAction.relationships.map((entry) => entry.relationshipId),
      expectedContinuityFingerprint: buildProductionSceneVideoMetadata(context.request, context.referencePackage).continuityFingerprint,
      expectedDimensions: { width: context.request.renderHints.width, height: context.request.renderHints.height },
      expectedMimeType: output.mimeType || "image/png",
      expectedIdentityLock: true,
      expectedActionClarity: context.request.educationalIntent.successCondition,
      deterministicQualityPassed,
      deterministicQualityChecks,
      lineageComplete,
    },
  };
  const validation = validateProductionSceneRenderResult(result);
  if (!validation.valid) {
    const error = new Error("Normalized production scene result is invalid.");
    error.code = "PRODUCTION_SCENE_RESULT_INVALID";
    error.validation = validation;
    throw error;
  }
  return result;
}

module.exports = { normalizeProductionSceneRenderResult };
