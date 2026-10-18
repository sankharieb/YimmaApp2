"use strict";

const fs = require("fs");
const crypto = require("crypto");
const {
  QUALITY_TIERS,
  DEFAULT_CHARACTER_ID,
  createCharacterAssetRegistry,
} = require("./characterAssetRegistry");
const { isProviderCompatible, normalizeQualityTier } = require("./characterProviderCompatibility");

function hashFile(filePath) {
  const hash = crypto.createHash("sha256");
  hash.update(fs.readFileSync(filePath));
  return hash.digest("hex");
}

function validateCharacterIdentity(options = {}) {
  const registry = options.registry || createCharacterAssetRegistry({ projectRoot: options.projectRoot });
  const characterId = options.characterId || DEFAULT_CHARACTER_ID;
  const requestedQualityTier = normalizeQualityTier(options.requestedQualityTier || QUALITY_TIERS.PRODUCTION);
  const characterEntry = registry.getCharacter(characterId);
  const canonicalFrontAbsolutePath = registry.resolveAbsolutePath(characterEntry.canonicalFrontImage);
  const canonicalAssetExists = fs.existsSync(canonicalFrontAbsolutePath);
  const approvedReferences = registry.getReferenceImages(characterId).map((entry) => ({
    id: entry.id,
    relativePath: entry.relativePath,
    absolutePath: entry.absolutePath,
    exists: fs.existsSync(entry.absolutePath),
  }));
  const missingApprovedReferences = approvedReferences
    .filter((entry) => !entry.exists)
    .map((entry) => entry.relativePath);
  const providerCompatibility = options.providerProfile
    ? isProviderCompatible({
        characterEntry,
        providerProfile: options.providerProfile,
        requestedQualityTier,
        requireIdentityLock: options.requireIdentityLock !== false,
      })
    : {
        compatible: true,
        requestedQualityTier,
        reasons: [],
        identityLockLevel: "unknown",
        supportedQualityTiers: [],
        providerSupportsIdentityLocking: options.requireIdentityLock !== true,
        cinematicQuality: "unknown",
        animationReady: false,
        providerKey: null,
      };

  const reasons = [];
  if (!canonicalAssetExists) {
    reasons.push(`Canonical asset is missing: ${characterEntry.canonicalFrontImage}`);
  }
  if (missingApprovedReferences.length > 0) {
    reasons.push(`Approved references are missing: ${missingApprovedReferences.join(", ")}`);
  }
  reasons.push(...providerCompatibility.reasons);

  return {
    valid: reasons.length === 0,
    characterId: characterEntry.id,
    assetVersion: characterEntry.version,
    qualityTier: requestedQualityTier,
    providerCompatibility,
    identityValidation: {
      canonicalAssetExists,
      registryEntryExists: true,
      approvedReferenceCount: approvedReferences.length,
      approvedReferenceIds: approvedReferences.filter((entry) => entry.exists).map((entry) => entry.id),
      missingReferencePaths: missingApprovedReferences,
      identityLockRequired: options.requireIdentityLock !== false,
    },
    canonicalAssetHash: canonicalAssetExists ? hashFile(canonicalFrontAbsolutePath) : null,
    approvedReferences,
    providerEligibility: {
      compatible: providerCompatibility.compatible,
      reasons: providerCompatibility.reasons.slice(),
    },
    reasons,
  };
}

module.exports = {
  validateCharacterIdentity,
};

