"use strict";

const fs = require("fs");
const path = require("path");

function assertSafeId(value, label) {
  if (typeof value !== "string" || !/^[A-Za-z0-9_-]+$/.test(value)) throw new Error(`${label} must be a safe artifact identifier`);
}

function createProductionSceneArtifactRepository(options = {}) {
  const dataRoot = path.resolve(options.dataRoot || path.join(process.cwd(), "data", "production-scene-renderer"));
  const roots = Object.freeze({
    requests: path.join(dataRoot, "requests"),
    referencePackages: path.join(dataRoot, "reference-packages"),
    execution: path.join(dataRoot, "execution"),
    results: path.join(dataRoot, "results"),
    diagnostics: path.join(dataRoot, "diagnostics"),
    media: path.join(dataRoot, "media"),
    qualityReviews: path.join(dataRoot, "quality-reviews"),
    regenerationSpecifications: path.join(dataRoot, "regeneration-specifications"),
    qualityEvaluations: path.join(dataRoot, "quality-evaluations"),
    characterLocks: path.join(dataRoot, "character-locks"),
    identityDiagnostics: path.join(dataRoot, "identity-diagnostics"),
  });

  function writeJson(root, id, value) {
    assertSafeId(id, "artifact id");
    fs.mkdirSync(root, { recursive: true });
    const target = path.join(root, `${id}.json`);
    fs.writeFileSync(target, `${JSON.stringify(value, null, 2)}\n`, "utf8");
    return path.relative(process.cwd(), target).replace(/\\/g, "/");
  }

  function readJson(root, id) {
    assertSafeId(id, "artifact id");
    const target = path.join(root, `${id}.json`);
    return fs.existsSync(target) ? JSON.parse(fs.readFileSync(target, "utf8")) : null;
  }

  function persistPreparedExecution(prepared) {
    return {
      requestPath: writeJson(roots.requests, prepared.request.sceneRenderRequestId, prepared.request),
      referencePackagePath: writeJson(roots.referencePackages, prepared.referencePackage.referencePackageId, prepared.referencePackage),
      executionPath: writeJson(roots.execution, prepared.executionRequest.executionRequestId, prepared.executionRequest),
      diagnosticsPath: writeJson(roots.diagnostics, prepared.executionRequest.executionRequestId, prepared.diagnostics || []),
      characterLockPath: writeJson(roots.characterLocks, `${prepared.request.sceneRenderRequestId}_yimma_lock`, prepared.executionRequest.identityLock),
    };
  }

  function persistRenderResult(result) {
    return writeJson(roots.results, result.sceneRenderResultId, result);
  }

  function persistHumanReview(review) { return writeJson(roots.qualityReviews, review.humanReviewId, review); }
  function persistRegenerationSpecification(specification) { return writeJson(roots.regenerationSpecifications, specification.regenerationSpecificationId, specification); }
  function persistQualityEvaluation(resultId, evaluation) { return writeJson(roots.qualityEvaluations, resultId, evaluation); }
  function persistIdentityDiagnostic(diagnostic) { return writeJson(roots.identityDiagnostics, diagnostic.identityDiagnosticId, diagnostic); }
  function assertRegenerationAttemptAvailable(requestId) {
    assertSafeId(requestId, "request id");
    if (readJson(roots.requests, requestId)) {
      const error = new Error("Regeneration attempt already exists.");
      error.code = "REGENERATION_ATTEMPT_ALREADY_EXISTS";
      throw error;
    }
    return true;
  }

  function explain(resultId) {
    const result = readJson(roots.results, resultId);
    if (!result) return null;
    return {
      result,
      executionRequest: readJson(roots.execution, result.executionTrace?.executionRequestId),
      referencePackage: readJson(roots.referencePackages, result.referencePackageId),
      request: readJson(roots.requests, result.requestId),
      diagnostics: readJson(roots.diagnostics, result.executionTrace?.executionRequestId),
    };
  }

  return { roots, persistPreparedExecution, persistRenderResult, persistHumanReview, persistRegenerationSpecification, persistQualityEvaluation, persistIdentityDiagnostic, assertRegenerationAttemptAvailable, explain };
}

module.exports = { createProductionSceneArtifactRepository };
