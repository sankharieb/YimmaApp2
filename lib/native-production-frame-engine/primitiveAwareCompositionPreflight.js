"use strict";

const { buildEntityOwnershipGraph } = require("./entityOwnershipGraph");
const { detectEntityCompositionConflicts } = require("./entityCompositionConflictDetector");
const { stableHash } = require("./nativeFrameCompositionPreflight");

function assetReference(asset) {
  return {
    assetId: asset.assetId,
    semanticName: asset.semanticName,
    repositoryRelativePath: asset.path,
    sha256: asset.sha256,
    productionEligible: asset.productionEligible,
  };
}

function resolveSafeBindings(sceneRequest, primitivePlan, studioRegistry) {
  const bindings = [{
    bindingRole: "ENVIRONMENT",
    ownerParticipantId: "environment",
    reference: sceneRequest.scene.environmentReference,
  }];
  for (const participant of primitivePlan.participants) {
    if (!participant.selectedAsset) continue;
    bindings.push({
      bindingRole: participant.characterType,
      ownerParticipantId: participant.participantId,
      reference: assetReference(participant.selectedAsset),
      primitiveId: participant.primitiveId,
    });
  }
  for (const object of sceneRequest.objects || []) {
    bindings.push({
      bindingRole: object.required ? "REQUIRED_OBJECT" : "OPTIONAL_OBJECT",
      ownerParticipantId: null,
      objectInstanceId: object.objectInstanceId,
      continuityId: object.continuityId,
      reference: object.reference,
    });
  }
  return bindings.map((binding) => ({ ...binding, entityComposition: studioRegistry.getAssetEntityComposition(binding.reference.assetId) }));
}

function buildPrimitiveAwareCompositionPreflight(input) {
  const resolvedAssets = resolveSafeBindings(input.sceneRequest, input.primitivePlan, input.studioRegistry);
  const baseGraph = buildEntityOwnershipGraph({ ...input, resolvedAssets });
  const semanticEdges = input.primitivePlan.externalObjectBindings.flatMap((binding) => [
    {
      edgeId: `external_binding:${binding.actorEntityId}:${binding.objectEntityId}`,
      sourceEntityId: binding.actorEntityId,
      sourceRegion: binding.bodyPart,
      relationshipType: binding.relationship,
      targetEntityId: binding.objectEntityId,
      attachmentIntent: binding.attachmentIntent,
      authority: binding.authority,
    },
    ...(binding.targetContact ? [{
      edgeId: `external_contact:${binding.objectEntityId}:${binding.targetContact.targetEntityId}`,
      sourceEntityId: binding.objectEntityId,
      sourceRegion: binding.targetContact.objectPart,
      relationshipType: "CONTACTS",
      targetEntityId: binding.targetContact.targetEntityId,
      targetRegion: binding.targetContact.targetRegion,
      authority: binding.authority,
    }] : []),
  ]);
  const ownershipGraph = {
    ...baseGraph,
    schemaVersion: "2.0.0",
    edges: [...baseGraph.edges, ...semanticEdges],
    primitiveBindings: input.primitivePlan.participants.map((participant) => ({
      participantId: participant.participantId,
      primitiveId: participant.primitiveId,
      status: participant.primitiveStatus,
      assetId: participant.selectedAsset?.assetId || null,
      objectOwnership: participant.objectOwnership,
    })),
    externalObjectBindings: input.primitivePlan.externalObjectBindings,
  };
  const conflicts = detectEntityCompositionConflicts(ownershipGraph);
  const primitiveBlockers = input.primitivePlan.missingReusablePrimitives.map((missingCapabilityId) => ({
    code: "REUSABLE_INTERACTION_PRIMITIVE_NOT_AVAILABLE",
    missingCapabilityId,
    message: "An approved production-eligible object-free character source does not satisfy the required reusable interaction capability.",
  }));
  const allBlockers = [...primitiveBlockers, ...conflicts];
  const blockerCodes = [...new Set(allBlockers.map((entry) => entry.code))].sort();
  const authoritativeObjectBindings = ownershipGraph.assetBindings.filter((binding) => binding.objectInstanceId
    && binding.entityComposition.primaryEntity?.visualAuthority === "AUTHORITATIVE"
    && binding.entityComposition.compositionType === "OBJECT_ONLY");
  const duplicateObjectIds = ownershipGraph.nodes.filter((node) => node.entityType === "OBJECT")
    .map((node) => node.entityId)
    .filter((id, index, ids) => ids.indexOf(id) !== index);
  const blocked = blockerCodes.length > 0 || authoritativeObjectBindings.length !== (input.sceneRequest.objects || []).filter((entry) => entry.required).length || duplicateObjectIds.length > 0;
  const result = {
    contractName: "PrimitiveAwareCompositionPreflightResult",
    schemaVersion: "1.0.0",
    sceneId: input.sceneRequest.sceneId,
    status: blocked ? "BLOCKED" : "READY",
    compositionEligible: !blocked,
    primitivePlanSha256: input.primitivePlan.planSha256,
    ownershipGraph,
    resolvedAssets: resolvedAssets.map((binding) => ({
      bindingRole: binding.bindingRole,
      ownerParticipantId: binding.ownerParticipantId,
      objectInstanceId: binding.objectInstanceId || null,
      continuityId: binding.continuityId || null,
      primitiveId: binding.primitiveId || null,
      assetId: binding.reference.assetId,
      semanticName: binding.reference.semanticName,
      sha256: binding.reference.sha256,
      compositionType: binding.entityComposition.compositionType,
    })),
    authoritativeObjectCount: authoritativeObjectBindings.length,
    authoritativeObjectAssetIds: authoritativeObjectBindings.map((binding) => binding.assetId),
    duplicateObjectIds,
    conflicts,
    primitiveBlockers,
    blockerCodes,
    nextAction: blocked ? "AUTHORIZE_MISSING_REUSABLE_PRIMITIVE" : "COMPOSE_FRAME",
    candidateGenerationEligible: !blocked,
    executionActivity: { pixelCompositionCount: 0, networkCalls: 0, providerCalls: 0, externalModelCalls: 0, imageGenerationCalls: 0, videoGenerationCalls: 0 },
  };
  return { ...result, preflightSha256: stableHash(result) };
}

function evaluateCandidateGenerationGate(preflight) {
  const eligible = preflight?.status === "READY"
    && preflight?.compositionEligible === true
    && Array.isArray(preflight?.conflicts)
    && preflight.conflicts.length === 0;
  return { eligible, code: eligible ? null : "CANDIDATE_GENERATION_BLOCKED_BY_PREFLIGHT" };
}

module.exports = { resolveSafeBindings, buildPrimitiveAwareCompositionPreflight, evaluateCandidateGenerationGate };
