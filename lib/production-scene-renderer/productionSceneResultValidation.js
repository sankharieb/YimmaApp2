"use strict";

const {
  CONTRACT_NAMES,
  PRODUCTION_SCENE_RENDERER_SCHEMA_VERSION,
  RENDER_RESULT_STATUSES,
  TERMINAL_RENDER_RESULT_STATUSES,
} = require("./types");
const {
  createCollector,
  findForbiddenFieldPaths,
  isRepositoryRelativePath,
  isSha256,
  requireArray,
  requireBoolean,
  requireEnum,
  requireIsoTimestamp,
  requireNullableString,
  requireObject,
  requirePositiveInteger,
  requireString,
  requireStringArray,
} = require("./validationUtils");
const { validateProductionSceneVideoMetadata } = require("./productionSceneVideoMetadata");

const RAW_PROVIDER_PAYLOAD_FIELDS = Object.freeze([
  "rawproviderpayload",
  "providerpayload",
  "requestpayload",
  "rawresponse",
  "responsebody",
  "requestbody",
]);

function validateConfidence(value, path, collector) {
  collector.require(
    value === null || (typeof value === "number" && Number.isFinite(value) && value >= 0 && value <= 1),
    path,
    "INVALID_CONFIDENCE",
    `${path} must be null or within 0..1`
  );
}

function validateProductionSceneRenderResult(result) {
  const collector = createCollector();
  if (!requireObject(collector, result, "result")) return collector.result();
  collector.require(
    result.contractName === CONTRACT_NAMES.RENDER_RESULT,
    "result.contractName",
    "INVALID_CONTRACT_NAME",
    `result.contractName must be ${CONTRACT_NAMES.RENDER_RESULT}`
  );
  collector.require(
    result.schemaVersion === PRODUCTION_SCENE_RENDERER_SCHEMA_VERSION,
    "result.schemaVersion",
    "INVALID_SCHEMA_VERSION",
    `result.schemaVersion must be ${PRODUCTION_SCENE_RENDERER_SCHEMA_VERSION}`
  );
  for (const field of [
    "sceneRenderResultId",
    "requestId",
    "missionId",
    "lessonProductionId",
    "sceneId",
    "providerId",
    "providerProfileId",
    "rendererMode",
    "referencePackageId",
    "continuityStateId",
  ]) {
    requireString(collector, result[field], `result.${field}`);
  }
  requirePositiveInteger(collector, result.sceneIndex, "result.sceneIndex");
  requireEnum(collector, result.status, RENDER_RESULT_STATUSES, "result.status");
  requireNullableString(collector, result.generatedAssetPath, "result.generatedAssetPath");
  requireNullableString(collector, result.generatedAssetMimeType, "result.generatedAssetMimeType");
  requireNullableString(collector, result.sha256, "result.sha256");
  requireNullableString(collector, result.previousSceneRenderId, "result.previousSceneRenderId");
  requireNullableString(collector, result.rawProviderMetadataReference, "result.rawProviderMetadataReference");
  requireIsoTimestamp(collector, result.createdAt, "result.createdAt");
  requireIsoTimestamp(collector, result.completedAt, "result.completedAt", true);

  for (const field of ["containsYimma", "containsLearner", "containsRequiredObjects", "finalFrameApprovedForReview", "humanReviewRequired", "publishApproved"]) {
    requireBoolean(collector, result[field], `result.${field}`);
  }
  requireStringArray(collector, result.detectedRequiredObjectIds, "result.detectedRequiredObjectIds");
  collector.require(result.humanReviewRequired === true, "result.humanReviewRequired", "HUMAN_REVIEW_REQUIRED", "humanReviewRequired must be true for V1");
  collector.require(result.publishApproved === false, "result.publishApproved", "RENDERER_CANNOT_PUBLISH", "publishApproved must remain false in a renderer result");

  for (const field of [
    "identityConfidence",
    "actionClarityConfidence",
    "sceneIntegrationConfidence",
    "sensorySafetyConfidence",
    "technicalQualityConfidence",
  ]) {
    validateConfidence(result[field], `result.${field}`, collector);
  }
  if (result.durationMs !== null) {
    collector.require(Number.isInteger(result.durationMs) && result.durationMs >= 0, "result.durationMs", "INVALID_DURATION", "result.durationMs must be null or a non-negative integer");
  }
  for (const field of ["width", "height"]) {
    collector.require(
      result[field] === null || (Number.isInteger(result[field]) && result[field] > 0),
      `result.${field}`,
      "INVALID_DIMENSION",
      `result.${field} must be null or a positive integer`
    );
  }
  requireObject(collector, result.diagnostics, "result.diagnostics");

  if (result.executionTrace !== undefined) {
    if (requireObject(collector, result.executionTrace, "result.executionTrace")) {
      requireString(collector, result.executionTrace.executionRequestId, "result.executionTrace.executionRequestId");
      requireString(collector, result.executionTrace.specificationSha256, "result.executionTrace.specificationSha256");
      requireNullableString(collector, result.executionTrace.providerExecutionId, "result.executionTrace.providerExecutionId");
      if (typeof result.executionTrace.specificationSha256 === "string") {
        collector.require(isSha256(result.executionTrace.specificationSha256), "result.executionTrace.specificationSha256", "INVALID_SHA256", "execution specification digest must be sha256");
      }
    }
  }
  if (result.providerCapabilityUsed !== undefined) requireString(collector, result.providerCapabilityUsed, "result.providerCapabilityUsed");
  if (result.videoReadyMetadata !== undefined) {
    const videoValidation = validateProductionSceneVideoMetadata(result.videoReadyMetadata);
    videoValidation.errors.forEach((error) => collector.add(error.path, error.code, error.code));
  }
  if (result.outputLineage !== undefined && requireObject(collector, result.outputLineage, "result.outputLineage")) {
    for (const field of ["missionId", "lessonProductionId", "sceneId", "sceneRenderRequestId", "referencePackageId", "sceneRenderResultId"]) {
      requireString(collector, result.outputLineage[field], `result.outputLineage.${field}`);
    }
    requireNullableString(collector, result.outputLineage.providerExecutionId, "result.outputLineage.providerExecutionId");
  }
  if (result.qualityHandoff !== undefined) requireObject(collector, result.qualityHandoff, "result.qualityHandoff");

  if (typeof result.generatedAssetPath === "string") {
    collector.require(
      isRepositoryRelativePath(result.generatedAssetPath),
      "result.generatedAssetPath",
      "OUTPUT_PATH_NOT_REPOSITORY_RELATIVE",
      "generatedAssetPath must be repository-relative"
    );
  }
  if (typeof result.sha256 === "string") {
    collector.require(isSha256(result.sha256), "result.sha256", "INVALID_SHA256", "result.sha256 must be a 64-character hex digest");
  }
  if (TERMINAL_RENDER_RESULT_STATUSES.includes(result.status)) {
    collector.require(result.completedAt !== null, "result.completedAt", "TERMINAL_RESULT_COMPLETION_REQUIRED", "terminal results require completedAt");
  }
  if (["PENDING", "RENDERING"].includes(result.status)) {
    collector.require(result.completedAt === null, "result.completedAt", "ACTIVE_RESULT_CANNOT_BE_COMPLETED", "PENDING and RENDERING results must have null completedAt");
  }
  if (result.status === "COMPLETED") {
    collector.require(isRepositoryRelativePath(result.generatedAssetPath), "result.generatedAssetPath", "COMPLETED_OUTPUT_REQUIRED", "COMPLETED results require a repository-relative generatedAssetPath");
    requireString(collector, result.generatedAssetMimeType, "result.generatedAssetMimeType");
    requirePositiveInteger(collector, result.width, "result.width");
    requirePositiveInteger(collector, result.height, "result.height");
    collector.require(isSha256(result.sha256), "result.sha256", "COMPLETED_HASH_REQUIRED", "COMPLETED results require a sha256 digest");
  }
  findForbiddenFieldPaths(result, RAW_PROVIDER_PAYLOAD_FIELDS, "result").forEach((path) => {
    collector.add(path, "RAW_PROVIDER_PAYLOAD_FORBIDDEN", `${path} must not embed raw provider payload data`);
  });
  return collector.result();
}

module.exports = {
  validateProductionSceneRenderResult,
};
