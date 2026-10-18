"use strict";

const { validateProductionSceneRenderResult } = require("../../lib/production-scene-renderer");
const { buildRenderResult } = require("./fixtures");
const { assertValid, assertInvalid } = require("./testAssertions");

function runResultValidationTests() {
  assertValid(validateProductionSceneRenderResult(buildRenderResult("PENDING")), "valid PENDING result");
  assertValid(validateProductionSceneRenderResult(buildRenderResult("COMPLETED")), "valid COMPLETED result");

  const confidence = buildRenderResult("COMPLETED");
  confidence.identityConfidence = 1.01;
  assertInvalid(validateProductionSceneRenderResult(confidence), "INVALID_CONFIDENCE", "confidence greater than one");

  const published = buildRenderResult("COMPLETED");
  published.publishApproved = true;
  assertInvalid(validateProductionSceneRenderResult(published), "RENDERER_CANNOT_PUBLISH", "renderer publish approval");

  const missingOutput = buildRenderResult("COMPLETED");
  missingOutput.generatedAssetPath = null;
  assertInvalid(validateProductionSceneRenderResult(missingOutput), "COMPLETED_OUTPUT_REQUIRED", "completed missing output");

  const missingCompletedAt = buildRenderResult("COMPLETED");
  missingCompletedAt.completedAt = null;
  assertInvalid(validateProductionSceneRenderResult(missingCompletedAt), "TERMINAL_RESULT_COMPLETION_REQUIRED", "completed missing timestamp");

  const rawPayload = buildRenderResult("COMPLETED");
  rawPayload.diagnostics.rawProviderPayload = { secret: "must not be embedded" };
  assertInvalid(validateProductionSceneRenderResult(rawPayload), "RAW_PROVIDER_PAYLOAD_FORBIDDEN", "raw provider payload object");
}

module.exports = { runResultValidationTests };
