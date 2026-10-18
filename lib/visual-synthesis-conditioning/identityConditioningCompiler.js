"use strict";

function mapAuthorityType(entity, constraint) {
  if (constraint.identityAuthority?.canonicalFingerprint) {
    return "CANONICAL_CHARACTER";
  }
  if (entity.entityType === "CHARACTER") {
    return "CHARACTER_IDENTITY";
  }
  if (entity.entityType === "OBJECT") {
    return "OBJECT_IDENTITY";
  }
  return "ENVIRONMENT_IDENTITY";
}

function compileIdentityConditioning(specification) {
  const identityByEntityId = new Map(
    specification.identityConstraints.map((constraint) => [constraint.entityId, constraint])
  );

  return {
    entities: specification.entities.map((entity) => {
      const constraint = identityByEntityId.get(entity.entityId);
      if (!constraint) {
        throw new Error(`IDENTITY_CONDITIONING_MISSING:${entity.entityId}`);
      }

      return {
        entityId: entity.entityId,
        entityType: entity.entityType,
        authorityType: mapAuthorityType(entity, constraint),
        continuityId: constraint.continuityId || entity.continuityId || null,
        characterId: constraint.identityAuthority?.characterId || null,
        assetId: constraint.identityAuthority?.assetId || null,
        semanticId: constraint.identityAuthority?.semanticId || null,
        canonicalFingerprint: constraint.identityAuthority?.canonicalFingerprint || null,
        sourceEvidence: [...(constraint.sourceAuthorities || [])].sort(),
        protectedTraits: [...(constraint.immutableTraits || [])].sort(),
      };
    }),
  };
}

module.exports = {
  compileIdentityConditioning,
};
