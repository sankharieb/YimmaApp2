"use strict";

const CONFLICT_CODES = Object.freeze({
  EMBEDDED_OBJECT: "EMBEDDED_OBJECT_CONFLICT",
  OBJECT_AUTHORITY: "OBJECT_AUTHORITY_CONFLICT",
  ACTOR_OWNERSHIP: "EMBEDDED_OBJECT_ACTOR_CONFLICT",
  CONTINUITY: "EMBEDDED_OBJECT_CONTINUITY_CONFLICT",
  UNKNOWN_COMPOSITION: "ASSET_ENTITY_COMPOSITION_UNKNOWN",
});

function participantForBinding(binding) {
  if (binding.ownerParticipantId) return binding.ownerParticipantId;
  const primary = binding.entityComposition.primaryEntity;
  if (primary.entityType === "CHARACTER") return primary.entityId;
  if (primary.entityType === "LEARNER") return "learner";
  return null;
}

function detectEntityCompositionConflicts(ownershipGraph) {
  const conflicts = [];
  const bindings = ownershipGraph.assetBindings;
  for (const binding of bindings) {
    if (binding.entityComposition.compositionType === "UNKNOWN_COMPOSITION") {
      conflicts.push({
        code: CONFLICT_CODES.UNKNOWN_COMPOSITION,
        assetId: binding.assetId,
        message: "Asset composition is unknown; safe independent composition cannot be proven.",
      });
    }
  }

  const objects = ownershipGraph.nodes.filter((node) => node.entityType === "OBJECT" && node.required);
  for (const object of objects) {
    const standalone = bindings.find((binding) => binding.objectInstanceId === object.entityId);
    const actorEdge = ownershipGraph.edges.find((edge) => edge.relationshipType === "MANIPULATES" && edge.targetEntityId === object.entityId);
    const embeddedClaims = [];
    for (const binding of bindings) {
      for (const embedded of binding.entityComposition.embeddedEntities || []) {
        if (embedded.entityType === "OBJECT" && embedded.semanticName === object.semanticName) embeddedClaims.push({ binding, embedded });
      }
    }
    for (const claim of embeddedClaims) {
      const { binding, embedded } = claim;
      if (standalone && embedded.independentCompositionPolicy === "PROHIBIT_SEPARATE_COMPOSITION") {
        conflicts.push({
          code: CONFLICT_CODES.EMBEDDED_OBJECT,
          objectInstanceId: object.entityId,
          semanticName: object.semanticName,
          embeddedAssetId: binding.assetId,
          standaloneAssetId: standalone.assetId,
          message: "An inseparable embedded object conflicts with independent composition of the required object.",
        });
      }
      const embeddedActor = participantForBinding(binding);
      if (actorEdge && embeddedActor && embeddedActor !== actorEdge.sourceEntityId) {
        conflicts.push({
          code: CONFLICT_CODES.ACTOR_OWNERSHIP,
          objectInstanceId: object.entityId,
          embeddedAssetId: binding.assetId,
          expectedActorId: actorEdge.sourceEntityId,
          embeddedActorId: embeddedActor,
          message: "Embedded object is visually owned by an actor that does not own the TeachingAction object.",
        });
      }
      if (object.continuityId && embedded.continuityCompatibility === "INCOMPATIBLE_WITH_INDEPENDENT_CONTINUITY") {
        conflicts.push({
          code: CONFLICT_CODES.CONTINUITY,
          objectInstanceId: object.entityId,
          continuityId: object.continuityId,
          embeddedAssetId: binding.assetId,
          authoritativeAssetId: object.authoritativeAssetId,
          message: "Embedded representation cannot preserve the required independently controlled continuity binding.",
        });
      }
    }
    const authorities = [];
    if (standalone?.entityComposition?.primaryEntity?.visualAuthority === "AUTHORITATIVE") authorities.push({ assetId: standalone.assetId, source: "PRIMARY_ENTITY" });
    for (const claim of embeddedClaims) if (claim.embedded.visualAuthority === "AUTHORITATIVE") authorities.push({ assetId: claim.binding.assetId, source: "EMBEDDED_ENTITY" });
    if (authorities.length > 1) {
      conflicts.push({
        code: CONFLICT_CODES.OBJECT_AUTHORITY,
        objectInstanceId: object.entityId,
        authorities,
        message: "Multiple assets claim visual authority over the same required object.",
      });
    }
  }
  return conflicts;
}

module.exports = { CONFLICT_CODES, detectEntityCompositionConflicts };
