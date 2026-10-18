"use strict";

const { createCollector, findForbiddenFieldPaths, requireArray, requireBoolean, requireObject, requirePositiveInteger, requireString } = require("./validationUtils");

function validateProductionSceneAnimationRequest(request) {
  const c = createCollector();
  if (!requireObject(c, request, "request")) return c.result();
  c.require(request.contractName === "ProductionSceneAnimationRequest", "request.contractName", "INVALID_CONTRACT", "request must be a ProductionSceneAnimationRequest");
  for (const field of ["schemaVersion", "animationRequestId", "sceneId", "motionIntent", "cameraMotion", "transitionIntent"]) requireString(c, request[field], `request.${field}`);
  requirePositiveInteger(c, request.durationMs, "request.durationMs");
  if (requireObject(c, request.approvedFrameArtifact, "request.approvedFrameArtifact")) {
    c.require(request.approvedFrameArtifact.approvalState === "APPROVED" && request.approvedFrameArtifact.animationSourceEligible === true, "request.approvedFrameArtifact", "APPROVED_FRAME_REQUIRED", "animation requires an ApprovedProductionFrame");
  }
  for (const field of ["characterMotions", "objectMotions", "contactConstraints", "identityLocks"]) requireArray(c, request[field], `request.${field}`);
  requireObject(c, request.continuityState, "request.continuityState");
  requireBoolean(c, request.firstFrameConditioning, "request.firstFrameConditioning");
  c.require(request.firstFrameConditioning === true, "request.firstFrameConditioning", "FIRST_FRAME_CONDITIONING_REQUIRED", "approved production frame must condition the clip first frame");
  if (request.optionalLastFrameTarget !== null) requireObject(c, request.optionalLastFrameTarget, "request.optionalLastFrameTarget");
  requireObject(c, request.narrationWindow, "request.narrationWindow");
  requireObject(c, request.outputRequirements, "request.outputRequirements");
  findForbiddenFieldPaths(request, ["provider", "providerid", "model", "modelname", "endpoint", "apikey", "prompt", "rawprompt"], "request").forEach((fieldPath) => c.add(fieldPath, "PROVIDER_CONTAMINATION", `${fieldPath} is forbidden in a provider-neutral animation request`));
  return c.result();
}

module.exports = { validateProductionSceneAnimationRequest };
