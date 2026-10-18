"use strict";

const { QUALITY_TIERS, IDENTITY_LOCK_LEVELS } = require("./characterAssetRegistry");

const QUALITY_TIER_ORDER = Object.freeze({
  [QUALITY_TIERS.PROTOTYPE]: 0,
  [QUALITY_TIERS.PRODUCTION]: 1,
  [QUALITY_TIERS.CINEMATIC]: 2,
  [QUALITY_TIERS.HERO]: 3,
});

function normalizeQualityTier(value, fallback = QUALITY_TIERS.PRODUCTION) {
  const normalized = String(value || fallback).trim().toLowerCase();
  return QUALITY_TIER_ORDER[normalized] != null ? normalized : fallback;
}

function compareQualityTiers(left, right) {
  return QUALITY_TIER_ORDER[normalizeQualityTier(left)] - QUALITY_TIER_ORDER[normalizeQualityTier(right)];
}

function getProviderCompatibility(characterEntry, providerProfile) {
  if (!providerProfile || !providerProfile.profileId) {
    return null;
  }
  return characterEntry.providerCompatibility[providerProfile.profileId] || null;
}

function isProviderCompatible({
  characterEntry,
  providerProfile,
  requestedQualityTier = QUALITY_TIERS.PRODUCTION,
  requireIdentityLock = true,
}) {
  const normalizedQualityTier = normalizeQualityTier(requestedQualityTier);
  const compatibility = getProviderCompatibility(characterEntry, providerProfile);

  if (!compatibility) {
    return {
      compatible: false,
      requestedQualityTier: normalizedQualityTier,
      reasons: [`Provider profile ${providerProfile.profileId} has no character compatibility definition.`],
      identityLockLevel: IDENTITY_LOCK_LEVELS.NONE,
      supportedQualityTiers: [],
      providerSupportsIdentityLocking: false,
      cinematicQuality: "unknown",
      animationReady: false,
    };
  }

  const reasons = [];
  const qualitySatisfied = compatibility.supportedQualityTiers.includes(normalizedQualityTier);
  const providerSupportsIdentityLocking = Boolean(compatibility.supportsIdentityLocking);

  if (!qualitySatisfied) {
    reasons.push(
      `Provider ${providerProfile.profileId} does not satisfy required quality tier ${normalizedQualityTier.toUpperCase()}.`
    );
  }

  if (requireIdentityLock && !providerSupportsIdentityLocking) {
    reasons.push(`Provider ${providerProfile.profileId} does not support required identity locking.`);
  }

  return {
    compatible: reasons.length === 0,
    requestedQualityTier: normalizedQualityTier,
    reasons,
    identityLockLevel: compatibility.identityLock,
    supportedQualityTiers: compatibility.supportedQualityTiers.slice(),
    providerSupportsIdentityLocking,
    cinematicQuality: compatibility.cinematicQuality,
    animationReady: compatibility.animationReady,
    providerKey: compatibility.providerKey,
  };
}

module.exports = {
  QUALITY_TIER_ORDER,
  normalizeQualityTier,
  compareQualityTiers,
  getProviderCompatibility,
  isProviderCompatible,
};

