"use strict";

const crypto = require("crypto");
const { stableStringify } = require("./productionSceneReferenceResolver");

function buildCharacterIdentityDiagnostic({ result, executionRequest }) {
  const lock = executionRequest.identityLock;
  const body = {
    contractName: "ProductionCharacterIdentityDiagnostic",
    schemaVersion: "1.0.0",
    sceneRenderResultId: result.sceneRenderResultId,
    sceneRenderRequestId: result.requestId,
    canonicalAssetId: lock.canonicalIdentityAssetId,
    canonicalSha256: lock.canonicalIdentityReference.contentSha256,
    poseAssetId: lock.poseGuidanceReference.assetId,
    poseSha256: lock.poseGuidanceReference.contentSha256,
    characterLockVersion: lock.characterLockVersion,
    protectedTraitSetVersion: lock.protectedTraitSetVersion,
    protectedTraits: [...lock.protectedTraits],
    forbiddenChanges: [...lock.forbiddenIdentityChanges],
    providerStrategy: "SINGLE_PASS_MULTI_REFERENCE_EDIT",
    referenceOrdering: executionRequest.references.map((entry, index) => ({ index, assetId: entry.referenceId, role: entry.referenceRole })),
    inputFidelityMode: "HIGH_GLOBAL",
    identityEvaluationStatus: "NOT_EVALUATED",
    humanReviewDecision: null,
    reviewReasons: [],
    continuityMetadata: { ...lock.continuityMetadata },
  };
  const digest = crypto.createHash("sha256").update(stableStringify(body)).digest("hex");
  return { ...body, identityDiagnosticId: `production_character_identity_diagnostic_${digest.slice(0, 20)}` };
}

module.exports = { buildCharacterIdentityDiagnostic };
