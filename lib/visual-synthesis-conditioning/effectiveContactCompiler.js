"use strict";

const { buildDeterministicHash } = require("./conditioningDiagnostics");

const VISIBILITY_PRIORITY_RANK = Object.freeze({
  LOW: 1,
  MEDIUM: 2,
  HIGH: 3,
  VERY_HIGH: 4,
});

const PERSISTENCE_RANK = Object.freeze({
  CONTACT_REQUIRED: 1,
  STATIC_START_CONTACT: 2,
  MAINTAINED_CONTACT: 3,
  MAINTAINED_ENCLOSURE_CONTACT: 4,
  TRANSITIONAL_INSERTION_CONTACT: 5,
});

function tokenizeRegion(region) {
  return String(region || "")
    .trim()
    .toLowerCase()
    .split(/[^a-z0-9]+/u)
    .filter(Boolean);
}

function chooseMostSpecificRegion(leftRegion, rightRegion) {
  if (!leftRegion) {
    return rightRegion || null;
  }
  if (!rightRegion) {
    return leftRegion || null;
  }

  const leftTokens = tokenizeRegion(leftRegion);
  const rightTokens = tokenizeRegion(rightRegion);
  const leftSet = new Set(leftTokens);
  const rightSet = new Set(rightTokens);

  const leftSubsetOfRight = leftTokens.length > 0 && leftTokens.every((token) => rightSet.has(token));
  const rightSubsetOfLeft = rightTokens.length > 0 && rightTokens.every((token) => leftSet.has(token));

  if (leftSubsetOfRight && rightTokens.length >= leftTokens.length) {
    return rightRegion;
  }
  if (rightSubsetOfLeft && leftTokens.length >= rightTokens.length) {
    return leftRegion;
  }

  if (rightTokens.length > leftTokens.length) {
    return rightRegion;
  }
  return leftRegion;
}

function buildCanonicalEndpoint(endpoint, identityByEntityId) {
  const continuityId = identityByEntityId.get(endpoint.entityId)?.continuityId || null;
  return {
    entityId: endpoint.entityId,
    region: endpoint.region || null,
    continuityId,
  };
}

function buildContactSignature(contact, identityByEntityId) {
  const source = buildCanonicalEndpoint(
    { entityId: contact.sourceEntityId, region: contact.sourceRegion },
    identityByEntityId
  );
  const target = buildCanonicalEndpoint(
    { entityId: contact.targetEntityId, region: contact.targetRegion },
    identityByEntityId
  );

  return {
    relationshipType: contact.relationshipType,
    sourceEntityId: source.entityId,
    sourceRegion: source.region,
    sourceContinuityId: source.continuityId,
    targetEntityId: target.entityId,
    targetRegion: target.region,
    targetContinuityId: target.continuityId,
    directed: true,
  };
}

function shouldCollapseInto(existing, incoming) {
  if (existing.relationshipType !== incoming.relationshipType) {
    return false;
  }
  if (existing.sourceEntityId !== incoming.sourceEntityId || existing.targetEntityId !== incoming.targetEntityId) {
    return false;
  }
  if (existing.sourceContinuityId !== incoming.sourceContinuityId || existing.targetContinuityId !== incoming.targetContinuityId) {
    return false;
  }

  const sameSourceRegion =
    (existing.sourceRegion || null) === (incoming.sourceRegion || null) ||
    chooseMostSpecificRegion(existing.sourceRegion, incoming.sourceRegion) === existing.sourceRegion ||
    chooseMostSpecificRegion(existing.sourceRegion, incoming.sourceRegion) === incoming.sourceRegion;

  if (!sameSourceRegion) {
    return false;
  }

  const canonicalTargetRegion = chooseMostSpecificRegion(existing.targetRegion, incoming.targetRegion);
  return canonicalTargetRegion === existing.targetRegion || canonicalTargetRegion === incoming.targetRegion;
}

function pickHighestVisibility(leftPriority, rightPriority) {
  const leftRank = VISIBILITY_PRIORITY_RANK[String(leftPriority || "MEDIUM").toUpperCase()] || 0;
  const rightRank = VISIBILITY_PRIORITY_RANK[String(rightPriority || "MEDIUM").toUpperCase()] || 0;
  return rightRank > leftRank ? rightPriority : leftPriority;
}

function pickStrictestPersistence(leftPersistence, rightPersistence) {
  const leftRank = PERSISTENCE_RANK[String(leftPersistence || "CONTACT_REQUIRED").toUpperCase()] || 0;
  const rightRank = PERSISTENCE_RANK[String(rightPersistence || "CONTACT_REQUIRED").toUpperCase()] || 0;
  return rightRank > leftRank ? rightPersistence : leftPersistence;
}

function canonicalizeContributor(contributor) {
  return {
    contactId: contributor.contactId,
    sourceEntityId: contributor.sourceEntityId,
    sourceRegion: contributor.sourceRegion || null,
    targetEntityId: contributor.targetEntityId,
    targetRegion: contributor.targetRegion || null,
    relationshipType: contributor.relationshipType,
    required: contributor.required === true,
    persistence: contributor.persistence,
    visibilityPriority: contributor.visibilityPriority,
    observableEvidence: [...(contributor.observableEvidence || [])].sort(),
  };
}

function compileEffectiveContacts(conditioningPackage) {
  const identityByEntityId = new Map(
    (conditioningPackage.identityConditioning?.entities || []).map((entity) => [entity.entityId, entity])
  );
  const contacts = (conditioningPackage.contactMap && conditioningPackage.contactMap.contacts) || [];
  const effectiveContacts = [];

  contacts.forEach((contact) => {
    const signature = buildContactSignature(contact, identityByEntityId);
    const existing = effectiveContacts.find((candidate) => shouldCollapseInto(candidate.signature, signature));

    if (!existing) {
      effectiveContacts.push({
        signature,
        relationshipType: contact.relationshipType,
        sourceEntityId: contact.sourceEntityId,
        sourceRegion: contact.sourceRegion || null,
        targetEntityId: contact.targetEntityId,
        targetRegion: contact.targetRegion || null,
        required: contact.required === true,
        persistence: contact.persistence,
        visibilityPriority: contact.visibilityPriority,
        observableEvidence: [...new Set(contact.observableEvidence || [])].sort(),
        contributors: [canonicalizeContributor(contact)],
      });
      return;
    }

    existing.sourceRegion = chooseMostSpecificRegion(existing.sourceRegion, contact.sourceRegion) || existing.sourceRegion;
    existing.targetRegion = chooseMostSpecificRegion(existing.targetRegion, contact.targetRegion) || existing.targetRegion;
    existing.signature.sourceRegion = existing.sourceRegion;
    existing.signature.targetRegion = existing.targetRegion;
    existing.required = existing.required || contact.required === true;
    existing.persistence = pickStrictestPersistence(existing.persistence, contact.persistence);
    existing.visibilityPriority = pickHighestVisibility(existing.visibilityPriority, contact.visibilityPriority);
    existing.observableEvidence = [...new Set([...existing.observableEvidence, ...(contact.observableEvidence || [])])].sort();
    existing.contributors.push(canonicalizeContributor(contact));
  });

  const normalized = effectiveContacts
    .map((contact, index) => {
      const stableShape = {
        relationshipType: contact.relationshipType,
        sourceEntityId: contact.sourceEntityId,
        sourceRegion: contact.sourceRegion,
        targetEntityId: contact.targetEntityId,
        targetRegion: contact.targetRegion,
        contributorContactIds: contact.contributors.map((entry) => entry.contactId).sort(),
      };
      const effectiveContactId = `effective_contact_${buildDeterministicHash(stableShape).slice(0, 16)}`;
      return {
        effectiveContactId,
        order: index,
        relationshipType: contact.relationshipType,
        sourceEntityId: contact.sourceEntityId,
        sourceRegion: contact.sourceRegion,
        targetEntityId: contact.targetEntityId,
        targetRegion: contact.targetRegion,
        required: contact.required,
        persistence: contact.persistence,
        visibilityPriority: contact.visibilityPriority,
        observableEvidence: [...contact.observableEvidence].sort(),
        contributorCount: contact.contributors.length,
        contributors: contact.contributors
          .slice()
          .sort((left, right) => left.contactId.localeCompare(right.contactId)),
      };
    })
    .sort((left, right) => left.effectiveContactId.localeCompare(right.effectiveContactId));

  return {
    required: normalized.length > 0,
    originalContactCount: contacts.length,
    effectiveContactCount: normalized.length,
    effectiveContacts: normalized,
  };
}

module.exports = {
  compileEffectiveContacts,
  chooseMostSpecificRegion,
};
