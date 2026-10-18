"use strict";

const {
  QUALITY_TIERS,
  IDENTITY_LOCK_LEVELS,
  DEFAULT_CHARACTER_ID,
  createCharacterAssetRegistry,
} = require("./characterAssetRegistry");
const { buildCharacterRenderProfile } = require("./characterRenderProfile");
const { validateCharacterIdentity } = require("./characterIdentityValidator");
const { isProviderCompatible, normalizeQualityTier } = require("./characterProviderCompatibility");

function inferRequestedQualityTier(options = {}) {
  if (options.requestedQualityTier) {
    return normalizeQualityTier(options.requestedQualityTier);
  }
  if (String(options.adapterOverride || "").trim().toLowerCase() === "local_mock") {
    return QUALITY_TIERS.PROTOTYPE;
  }
  const mediaType = String(options.selectedMediaType || "").trim().toUpperCase();
  if (mediaType === "VIDEO" || mediaType === "MULTIMODAL") {
    return QUALITY_TIERS.HERO;
  }
  if (mediaType === "SHORT_ANIMATION" || mediaType === "IMAGE_SEQUENCE") {
    return QUALITY_TIERS.CINEMATIC;
  }
  return QUALITY_TIERS.PRODUCTION;
}

function createCharacterAssetLibrary(options = {}) {
  const registry = options.registry || createCharacterAssetRegistry({ projectRoot: options.projectRoot });

  function getCharacter(characterId = DEFAULT_CHARACTER_ID) {
    return registry.getCharacter(characterId);
  }

  function listCharacters() {
    return registry.listCharacters();
  }

  function buildRenderProfile(input = {}) {
    const requestedQualityTier = inferRequestedQualityTier({
      ...input,
      adapterOverride: input.adapterOverride || options.adapterOverride,
    });
    return buildCharacterRenderProfile({
      registry,
      characterId: input.characterId || DEFAULT_CHARACTER_ID,
      characterEntry: input.characterEntry,
      requestedQualityTier,
      projectRoot: options.projectRoot,
    });
  }

  function validateIdentity(input = {}) {
    const requestedQualityTier = inferRequestedQualityTier({
      ...input,
      adapterOverride: input.adapterOverride || options.adapterOverride,
    });
    return validateCharacterIdentity({
      registry,
      characterId: input.characterId || DEFAULT_CHARACTER_ID,
      providerProfile: input.providerProfile || null,
      requestedQualityTier,
      requireIdentityLock: input.requireIdentityLock !== false,
      projectRoot: options.projectRoot,
    });
  }

  function checkProviderCompatibility(input = {}) {
    const characterEntry = input.characterEntry || getCharacter(input.characterId || DEFAULT_CHARACTER_ID);
    return isProviderCompatible({
      characterEntry,
      providerProfile: input.providerProfile,
      requestedQualityTier: inferRequestedQualityTier({
        ...input,
        adapterOverride: input.adapterOverride || options.adapterOverride,
      }),
      requireIdentityLock: input.requireIdentityLock !== false,
    });
  }

  function buildCharacterContext(input = {}) {
    const characterId = input.characterId || DEFAULT_CHARACTER_ID;
    const characterEntry = getCharacter(characterId);
    const renderProfile = buildRenderProfile({
      ...input,
      characterId,
      characterEntry,
    });
    const validationReport = validateIdentity({
      ...input,
      characterId,
      providerProfile: input.providerProfile || null,
    });
    return {
      characterEntry,
      renderProfile,
      validationReport,
      diagnostics: {
        characterId: characterEntry.id,
        assetVersion: characterEntry.version,
        qualityTier: renderProfile.renderQuality.requestedQualityTier,
        providerCompatibility: validationReport.providerCompatibility.compatible ? "compatible" : "incompatible",
        identityValidation: validationReport.valid ? "passed" : "failed",
        canonicalAssetHash: validationReport.canonicalAssetHash,
        approvedReferences: validationReport.identityValidation.approvedReferenceIds,
        providerEligibility: validationReport.providerEligibility.compatible ? "eligible" : "ineligible",
      },
    };
  }

  return {
    getCharacter,
    listCharacters,
    buildRenderProfile,
    validateCharacterIdentity: validateIdentity,
    isProviderCompatible: checkProviderCompatibility,
    buildCharacterContext,
    _internal: {
      registry,
      inferRequestedQualityTier,
      QUALITY_TIERS,
      IDENTITY_LOCK_LEVELS,
    },
  };
}

module.exports = {
  createCharacterAssetLibrary,
  inferRequestedQualityTier,
};
