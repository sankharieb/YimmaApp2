"use strict";

const fs = require("fs");
const path = require("path");
const { validateProductionCharacterPreservationRequest } = require("./productionCharacterPreservation");

const REQUIRED_PRESERVATION_CAPABILITIES = Object.freeze([
  "characterReference",
  "strongCharacterConsistency",
  "subjectSpecificEdit",
  "maskedImageEdit",
  "identityConditioning",
  "poseConditioning",
  "compositionPreservation",
  "referenceStrengthControl",
]);

function createBlockedResult(request, code, diagnostics = []) {
  return {
    contractName: "ProductionCharacterPreservationResult",
    schemaVersion: "1.0.0",
    preservationResultId: `${request?.preservationRequestId || "unknown"}_blocked`,
    preservationRequestId: request?.preservationRequestId || "unknown",
    sourceSceneArtifactId: request?.targetSceneArtifact?.artifactId || "unknown",
    canonicalCharacterLockId: request?.canonicalCharacterLock?.canonicalIdentityAssetId || "unknown",
    status: "BLOCKED",
    outputArtifact: null,
    characterIdentityStatus: "NOT_EVALUATED",
    scenePreservationStatus: "NOT_EVALUATED",
    teachingActionPreservationStatus: "NOT_EVALUATED",
    continuityMetadata: request?.canonicalCharacterLock?.continuityMetadata || {},
    technicalInspection: { passed: false, diagnostics },
    requiresHumanReview: true,
    publicationEligible: false,
    code,
  };
}

function validateAdapter(adapter) {
  return Boolean(
    adapter &&
    typeof adapter.adapterId === "string" &&
    typeof adapter.probeCapabilities === "function" &&
    typeof adapter.translate === "function" &&
    typeof adapter.executePreservation === "function"
  );
}

function createProductionCharacterPreservationAdapter(options = {}) {
  const adapter = options.adapter || null;
  const projectRoot = path.resolve(options.projectRoot || process.cwd());

  function prepare(request, context = {}) {
    const validation = validateProductionCharacterPreservationRequest(request);
    if (!validation.valid) return { ok: false, code: "PRODUCTION_CHARACTER_PRESERVATION_REQUEST_INVALID", diagnostics: validation.errors, translation: null };
    if (!validateAdapter(adapter)) return { ok: false, code: "PRODUCTION_CHARACTER_PRESERVATION_PROVIDER_NOT_AVAILABLE", diagnostics: [], translation: null };
    const sourcePath = path.resolve(projectRoot, request.targetSceneArtifact.repositoryRelativePath);
    if (!fs.existsSync(sourcePath)) return { ok: false, code: "PRODUCTION_CHARACTER_PRESERVATION_SOURCE_FRAME_NOT_FOUND", diagnostics: [{ sourcePath: request.targetSceneArtifact.repositoryRelativePath }], translation: null };
    const capabilityProbe = adapter.probeCapabilities({ request, context });
    const translation = adapter.translate(request, { ...context, projectRoot, capabilityProbe });
    const blockers = [...(capabilityProbe.blockers || []), ...(translation.blockers || [])];
    for (const capabilityId of REQUIRED_PRESERVATION_CAPABILITIES) {
      const state = capabilityProbe.requiredCapabilities?.[capabilityId]?.status || "UNKNOWN";
      if (state !== "SUPPORTED") blockers.push(`PRODUCTION_CHARACTER_PRESERVATION_CAPABILITY_${capabilityId.toUpperCase()}_${state}`);
    }
    if (request.preservationRegion.status !== "AVAILABLE") blockers.push("PRODUCTION_CHARACTER_PRESERVATION_MASK_NOT_AVAILABLE");
    const uniqueBlockers = [...new Set(blockers)];
    return {
      ok: uniqueBlockers.length === 0 && translation.executionReady === true,
      code: uniqueBlockers[0] || "PRODUCTION_CHARACTER_PRESERVATION_READY",
      diagnostics: uniqueBlockers.map((code) => ({ code })),
      capabilityProbe,
      translation,
    };
  }

  async function execute(request, context = {}) {
    const prepared = prepare(request, context);
    if (!prepared.ok) return { ok: false, prepared, result: createBlockedResult(request, prepared.code, prepared.diagnostics) };
    if (context.executionAuthorized !== true) {
      const code = "PRODUCTION_CHARACTER_PRESERVATION_EXECUTION_NOT_AUTHORIZED";
      return { ok: false, prepared, result: createBlockedResult(request, code, [{ code }]) };
    }
    return adapter.executePreservation(request, { ...context, prepared });
  }

  return { adapter, requiredCapabilities: [...REQUIRED_PRESERVATION_CAPABILITIES], prepare, execute };
}

module.exports = { REQUIRED_PRESERVATION_CAPABILITIES, createBlockedResult, createProductionCharacterPreservationAdapter };
