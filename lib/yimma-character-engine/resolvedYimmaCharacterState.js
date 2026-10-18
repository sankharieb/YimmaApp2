"use strict";

const { validateYimmaCharacterState } = require("./yimmaCharacterState");
const { validateYimmaAction, ACTION_SUPPORT } = require("./yimmaActionVocabulary");

function resolveYimmaCharacterState(state, context) {
  const validation = validateYimmaCharacterState(state);
  if (!validation.valid) return { resolved: false, code: "YIMMA_CHARACTER_STATE_INVALID", diagnostics: validation.errors, state: null };
  const { definition, assetResolver } = context;
  const actionDefinition = validateYimmaAction(state.action).definition;
  const canonical = assetResolver.resolveCanonicalIdentity(definition.primaryCanonicalIdentityAssetId);
  const pose = assetResolver.resolvePose(state.pose, state.entityCompositionConstraint || null);
  const expression = assetResolver.resolveExpression(state.expression);
  const animation = assetResolver.resolveAnimationEvidence(state.pose);
  const diagnostics = [];
  const warnings = [];
  if (!canonical.resolved) diagnostics.push(canonical.code);
  if (!pose.resolved) diagnostics.push(pose.code);
  if (!expression.resolved) diagnostics.push(expression.code);
  if (!animation.resolved) warnings.push(animation.code);
  const productionReadiness = canonical.resolved && pose.resolved && expression.resolved ? "READY" : "BLOCKED";
  const actionSupport = pose.resolved ? ACTION_SUPPORT.SUPPORTED_BY_EXISTING_ASSET : ACTION_SUPPORT.UNSUPPORTED;
  const resolvedState = {
    contractName: "ResolvedYimmaCharacterState",
    schemaVersion: "1.0.0",
    stateId: state.stateId,
    characterId: "yimma",
    characterDefinitionVersion: definition.characterDefinitionVersion,
    canonicalFingerprint: definition.canonicalFingerprint,
    canonicalEvidenceSetFingerprint: definition.canonicalEvidenceSetFingerprint,
    canonicalIdentityEvidence: canonical.asset || null,
    selectedPose: pose.asset || null,
    poseCompositionCompatibility: pose.compositionCompatibility || null,
    selectedExpression: expression.asset || null,
    selectedAnimationEvidence: animation.asset || null,
    semanticAction: state.action,
    actionPhase: state.actionPhase,
    actionMotionIntent: actionDefinition.motionIntent,
    actionSupport,
    role: state.role,
    orientation: state.orientation,
    attentionTarget: state.attentionTarget,
    interactionTarget: state.interactionTarget,
    screenPosition: state.screenPosition,
    scale: state.scale,
    continuityId: state.continuityId,
    approvedPreviousFrameEvidence: state.approvedPreviousFrameEvidence,
    assetHashes: {
      canonical: canonical.asset?.sha256 || null,
      pose: pose.asset?.sha256 || null,
      expression: expression.asset?.sha256 || null,
      animation: animation.asset?.sha256 || null,
    },
    productionReadiness,
    motionRequirement: animation.resolved ? "SUPPORTED_BY_ANIMATION" : "REQUIRES_MOTION_SYNTHESIS",
    diagnostics: [...new Set(diagnostics)],
    warnings: [...new Set(warnings)],
  };
  return { resolved: productionReadiness === "READY", code: productionReadiness === "READY" ? "YIMMA_CHARACTER_STATE_READY" : "YIMMA_CHARACTER_STATE_BLOCKED", diagnostics: resolvedState.diagnostics, state: resolvedState };
}

module.exports = { resolveYimmaCharacterState };
