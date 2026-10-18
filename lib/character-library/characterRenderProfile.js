"use strict";

const fs = require("fs");
const {
  QUALITY_TIERS,
  DEFAULT_CHARACTER_ID,
  createCharacterAssetRegistry,
} = require("./characterAssetRegistry");
const { normalizeQualityTier } = require("./characterProviderCompatibility");

function buildCharacterRenderProfile(options = {}) {
  const registry = options.registry || createCharacterAssetRegistry({ projectRoot: options.projectRoot });
  const characterEntry = options.characterEntry || registry.getCharacter(options.characterId || DEFAULT_CHARACTER_ID);
  const referenceImages = registry
    .getReferenceImages(characterEntry.id)
    .filter((entry) => fs.existsSync(entry.absolutePath));
  const requestedQualityTier = normalizeQualityTier(options.requestedQualityTier || QUALITY_TIERS.PRODUCTION);

  return {
    characterId: characterEntry.id,
    assetVersion: characterEntry.version,
    referenceImages: referenceImages.map((entry) => ({
      id: entry.id,
      role: entry.role,
      relativePath: entry.relativePath,
      absolutePath: entry.absolutePath,
    })),
    identityRules: {
      preserveFace: true,
      preserveColors: true,
      preserveBodyShape: true,
      preserveProportions: true,
      preserveSilhouette: true,
      preserveEyes: true,
      preserveFriendlyExpression: true,
      redesignForbidden: true,
    },
    lightingStyle: characterEntry.approvedLighting,
    materialStyle: characterEntry.approvedMaterials,
    cameraStyle: {
      framing: "child_friendly_medium_scene",
      avoidPosterLayout: true,
      avoidObjectCardLayout: true,
    },
    renderQuality: {
      requestedQualityTier,
      minimumQualityTier: characterEntry.minimumQualityTier,
    },
    providerRequirements: {
      identityLockRequired: true,
      multiReferencePreferred: true,
      minimumQualityTier: characterEntry.minimumQualityTier,
    },
    sceneRequirements: {
      fullEducationalSceneRequired: true,
      mascotMustBeIntegrated: true,
      avoidStickerLook: true,
      avoidPosterLook: true,
    },
    futureAnimationRequirements: {
      animationReady: characterEntry.animationReady,
      futureRigId: characterEntry.futureRigId,
    },
  };
}

module.exports = {
  buildCharacterRenderProfile,
};

