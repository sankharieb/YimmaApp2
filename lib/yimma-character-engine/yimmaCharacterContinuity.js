"use strict";

function validateResolvedAsset(asset, label, errors) {
  if (!asset) { errors.push(`${label}_MISSING`); return; }
  if (!asset.editoriallyApproved) errors.push(`${label}_UNAPPROVED`);
  if (!asset.technicallyUsable) errors.push(`${label}_TECHNICALLY_UNUSABLE`);
  if (!asset.productionEligible) errors.push(`${label}_PRODUCTION_INELIGIBLE`);
  if ((asset.aliases || []).includes("legacy")) errors.push(`${label}_LEGACY_SUBSTITUTION`);
}

function validateYimmaCharacterContinuity(previousState, currentState) {
  const errors = [];
  if (!previousState || !currentState) errors.push("YIMMA_CONTINUITY_STATE_REQUIRED");
  if (previousState?.characterId !== currentState?.characterId) errors.push("YIMMA_CHARACTER_ID_DRIFT");
  if (previousState?.canonicalFingerprint !== currentState?.canonicalFingerprint) errors.push("YIMMA_CANONICAL_IDENTITY_DRIFT");
  if (previousState?.characterDefinitionVersion !== currentState?.characterDefinitionVersion) errors.push("YIMMA_CHARACTER_DEFINITION_VERSION_DRIFT");
  if (previousState?.continuityId !== currentState?.continuityId) errors.push("YIMMA_CONTINUITY_ID_DRIFT");
  validateResolvedAsset(currentState?.canonicalIdentityEvidence, "YIMMA_CANONICAL_ASSET", errors);
  validateResolvedAsset(currentState?.selectedPose, "YIMMA_POSE_ASSET", errors);
  validateResolvedAsset(currentState?.selectedExpression, "YIMMA_EXPRESSION_ASSET", errors);
  return { valid: errors.length === 0, errors };
}

function buildYimmaCharacterContinuityState(previousState, currentState) {
  const validation = previousState ? validateYimmaCharacterContinuity(previousState, currentState) : { valid: true, errors: [] };
  return {
    contractName: "YimmaCharacterContinuityState",
    schemaVersion: "1.0.0",
    characterId: currentState.characterId,
    canonicalFingerprint: currentState.canonicalFingerprint,
    characterDefinitionVersion: currentState.characterDefinitionVersion,
    continuityId: currentState.continuityId,
    previousStateId: previousState?.stateId || null,
    currentStateId: currentState.stateId,
    poseTransition: { from: previousState?.selectedPose?.semanticName || null, to: currentState.selectedPose?.semanticName || null },
    expressionTransition: { from: previousState?.selectedExpression?.semanticName || null, to: currentState.selectedExpression?.semanticName || null },
    orientation: currentState.orientation,
    screenPosition: currentState.screenPosition,
    scale: currentState.scale,
    identityEvidence: currentState.canonicalIdentityEvidence,
    approvedPreviousFrameEvidence: currentState.approvedPreviousFrameEvidence,
    valid: validation.valid,
    diagnostics: validation.errors,
  };
}

module.exports = { validateYimmaCharacterContinuity, buildYimmaCharacterContinuityState };
