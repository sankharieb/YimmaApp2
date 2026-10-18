"use strict";

const path = require("path");

const QUALITY_TIERS = Object.freeze({
  PROTOTYPE: "prototype",
  PRODUCTION: "production",
  CINEMATIC: "cinematic",
  HERO: "hero",
});

const IDENTITY_LOCK_LEVELS = Object.freeze({
  NONE: "none",
  LIMITED: "limited",
  HIGH: "high",
  HIGHEST: "highest",
});

const CHARACTER_STATUS = Object.freeze({
  APPROVED: "approved",
  DRAFT: "draft",
  DEPRECATED: "deprecated",
});

const DEFAULT_CHARACTER_ID = "yimma";

const DEFAULT_CHARACTERS = Object.freeze([
  {
    id: DEFAULT_CHARACTER_ID,
    displayName: "Yimma",
    version: "1.0.0",
    status: CHARACTER_STATUS.APPROVED,
    canonicalFrontImage: "assets/mascot/canonical/front.png",
    approvedReferenceImages: [
      { id: "front", relativePath: "assets/mascot/canonical/front.png", role: "identity_primary" },
      { id: "three_quarter_left", relativePath: "assets/mascot/canonical/three_quarter_left.png", role: "identity_angle" },
      { id: "three_quarter_right", relativePath: "assets/mascot/canonical/three_quarter_right.png", role: "identity_angle" },
      { id: "side_left", relativePath: "assets/mascot/canonical/side_left.png", role: "identity_side" },
      { id: "side_right", relativePath: "assets/mascot/canonical/side_right.png", role: "identity_side" },
      { id: "expression_neutral", relativePath: "assets/mascot/canonical/expression_neutral.png", role: "expression_neutral" },
      { id: "expression_smile", relativePath: "assets/mascot/canonical/expression_smile.png", role: "expression_smile" },
      { id: "expression_sheet", relativePath: "assets/mascot/canonical/expression_sheet.png", role: "expression_sheet" },
      { id: "color_reference", relativePath: "assets/mascot/canonical/color_reference.png", role: "material_color" },
    ],
    approvedExpressions: ["neutral", "gentle_smile", "encouraging", "curious", "calm_celebration"],
    approvedPoses: [
      { id: "idle", relativePath: "assets/mascot/poses/mascot_idle.png" },
      { id: "point_right", relativePath: "assets/mascot/poses/mascot_point_right.png" },
      { id: "look_right", relativePath: "assets/mascot/poses/mascot_look_right.png" },
      { id: "brush", relativePath: "assets/mascot/poses/mascot_brush.png" },
      { id: "celebrate", relativePath: "assets/mascot/poses/mascot_celebrate.png" },
    ],
    approvedLighting: {
      key: "soft_studio_warm",
      fill: "gentle_diffuse_fill",
      rim: "subtle_child_safe_edge_separation",
    },
    approvedMaterials: {
      skin: "soft_polished_3d",
      eyes: "glossy_lavender_purple",
      blush: "soft_diffuse",
      gills: "soft_lilac_translucent",
    },
    approvedColorPalette: ["#f6d7de", "#efbccb", "#c89adf", "#8f66c9", "#fff4f7"],
    approvedEyeStyle: {
      irisColor: "purple_lavender",
      gloss: "high_soft_gloss",
      expressionTone: "gentle_trusting",
    },
    approvedBodyProportions: {
      silhouette: "rounded_baby_like_axolotl",
      headToBodyRatio: "large_head_soft_body",
      tailStyle: "short_soft_curved_tail",
      gillStyle: "soft_side_gill_frills",
    },
    providerCompatibility: {
      provider_profile_openai_image_v1: {
        providerKey: "openai_image_v1",
        identityLock: IDENTITY_LOCK_LEVELS.LIMITED,
        cinematicQuality: "medium",
        animationReady: false,
        supportedQualityTiers: [QUALITY_TIERS.PROTOTYPE, QUALITY_TIERS.PRODUCTION],
        supportsIdentityLocking: true,
      },
      provider_profile_openai_scene_image_v1: {
        providerKey: "openai_scene_image_v1",
        identityLock: IDENTITY_LOCK_LEVELS.LIMITED,
        cinematicQuality: "medium",
        animationReady: false,
        supportedQualityTiers: [QUALITY_TIERS.PROTOTYPE, QUALITY_TIERS.PRODUCTION],
        supportsIdentityLocking: true,
      },
      provider_profile_openai_lesson_integrated_scene_v1: {
        providerKey: "openai_lesson_integrated_scene_v1",
        identityLock: IDENTITY_LOCK_LEVELS.LIMITED,
        cinematicQuality: "medium",
        animationReady: false,
        supportedQualityTiers: [QUALITY_TIERS.PROTOTYPE, QUALITY_TIERS.PRODUCTION],
        supportsIdentityLocking: true,
      },
      provider_profile_image_reference_v1: {
        providerKey: "reference_image_generation_v1",
        identityLock: IDENTITY_LOCK_LEVELS.HIGH,
        cinematicQuality: "high",
        animationReady: false,
        supportedQualityTiers: [QUALITY_TIERS.PRODUCTION, QUALITY_TIERS.CINEMATIC],
        supportsIdentityLocking: true,
      },
      provider_profile_animation_v1: {
        providerKey: "animation_reference_v1",
        identityLock: IDENTITY_LOCK_LEVELS.HIGH,
        cinematicQuality: "high",
        animationReady: "prototype",
        supportedQualityTiers: [QUALITY_TIERS.PRODUCTION, QUALITY_TIERS.CINEMATIC],
        supportsIdentityLocking: true,
      },
      provider_profile_video_v1: {
        providerKey: "video_reference_v1",
        identityLock: IDENTITY_LOCK_LEVELS.HIGHEST,
        cinematicQuality: "highest",
        animationReady: true,
        supportedQualityTiers: [QUALITY_TIERS.CINEMATIC, QUALITY_TIERS.HERO],
        supportsIdentityLocking: true,
      },
      provider_profile_local_mock_v1: {
        providerKey: "local_mock_v1",
        identityLock: IDENTITY_LOCK_LEVELS.NONE,
        cinematicQuality: "low",
        animationReady: false,
        supportedQualityTiers: [QUALITY_TIERS.PROTOTYPE],
        supportsIdentityLocking: false,
      },
    },
    minimumQualityTier: QUALITY_TIERS.PRODUCTION,
    animationReady: false,
    futureRigId: null,
    fallbackReferenceImage: "assets/mascot/poses/mascot_idle.png",
    providerCompatibilityNotes: {
      openai_scene_image_v1: "Prototype and production-supporting reference image path with limited identity lock.",
      leonardo_scene_image_v1: "Future high-fidelity hero still generation target.",
      google_veo_video_v1: "Future motion-capable lesson video target.",
      runway_video_v1: "Future animation and motion-compositing target.",
      future_3d_renderer_v1: "Long-term rigged-character production target.",
    },
  },
]);

function clone(value) {
  return JSON.parse(JSON.stringify(value));
}

function resolveAbsolutePath(projectRoot, relativePath) {
  return path.resolve(projectRoot, String(relativePath || "").replace(/\//g, path.sep));
}

function createCharacterAssetRegistry(options = {}) {
  const projectRoot = path.resolve(options.projectRoot || process.cwd());
  const characters = new Map();

  for (const character of DEFAULT_CHARACTERS) {
    characters.set(character.id, clone(character));
  }

  function listCharacters() {
    return Array.from(characters.values()).map((character) => clone(character));
  }

  function getCharacter(characterId = DEFAULT_CHARACTER_ID) {
    const record = characters.get(characterId);
    if (!record) {
      throw new Error(`Character asset registry entry not found: ${characterId}`);
    }
    return clone(record);
  }

  function getReferenceImages(characterId = DEFAULT_CHARACTER_ID) {
    const character = getCharacter(characterId);
    return character.approvedReferenceImages.map((entry) => ({
      ...entry,
      absolutePath: resolveAbsolutePath(projectRoot, entry.relativePath),
    }));
  }

  function getFallbackReferenceImage(characterId = DEFAULT_CHARACTER_ID) {
    const character = getCharacter(characterId);
    return {
      relativePath: character.fallbackReferenceImage,
      absolutePath: resolveAbsolutePath(projectRoot, character.fallbackReferenceImage),
    };
  }

  return {
    listCharacters,
    getCharacter,
    getReferenceImages,
    getFallbackReferenceImage,
    resolveAbsolutePath: (relativePath) => resolveAbsolutePath(projectRoot, relativePath),
    _internal: {
      projectRoot,
      characters,
    },
  };
}

module.exports = {
  QUALITY_TIERS,
  IDENTITY_LOCK_LEVELS,
  CHARACTER_STATUS,
  DEFAULT_CHARACTER_ID,
  DEFAULT_CHARACTERS,
  createCharacterAssetRegistry,
};
