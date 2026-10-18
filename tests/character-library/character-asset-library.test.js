"use strict";

const assert = require("assert");
const path = require("path");
const {
  createCharacterAssetLibrary,
  inferRequestedQualityTier,
} = require("../../lib/character-library/characterAssetLibrary");
const { auditYimmaPoses } = require("../../scripts/audit-yimma-poses");
const {
  QUALITY_TIERS,
  DEFAULT_CHARACTER_ID,
} = require("../../lib/character-library/characterAssetRegistry");

function createOpenAiSceneProfile() {
  return {
    profileId: "provider_profile_openai_scene_image_v1",
    capabilities: ["image_generation", "scene_generation", "reference_character", "consistent_character"],
  };
}

function createLocalMockProfile() {
  return {
    profileId: "provider_profile_local_mock_v1",
    capabilities: ["image_generation"],
  };
}

async function runCharacterAssetLibraryTests() {
  const library = createCharacterAssetLibrary({
    projectRoot: path.resolve(__dirname, "..", ".."),
  });

  {
    const characters = library.listCharacters();
    assert.strictEqual(characters.length >= 1, true);
    assert.strictEqual(characters[0].id, DEFAULT_CHARACTER_ID);
  }

  {
    const character = library.getCharacter(DEFAULT_CHARACTER_ID);
    assert.strictEqual(character.displayName, "Yimma");
    assert.strictEqual(character.minimumQualityTier, QUALITY_TIERS.PRODUCTION);
    assert.strictEqual(character.canonicalFrontImage, "assets/mascot/canonical/front.png");
  }

  {
    const renderProfile = library.buildRenderProfile({
      characterId: DEFAULT_CHARACTER_ID,
      providerProfile: createOpenAiSceneProfile(),
      selectedMediaType: "STATIC_IMAGE",
    });
    assert.strictEqual(renderProfile.characterId, DEFAULT_CHARACTER_ID);
    assert.strictEqual(renderProfile.renderQuality.requestedQualityTier, QUALITY_TIERS.PRODUCTION);
    assert.strictEqual(renderProfile.referenceImages.length > 0, true);
  }

  {
    const validation = library.validateCharacterIdentity({
      characterId: DEFAULT_CHARACTER_ID,
      providerProfile: createOpenAiSceneProfile(),
      selectedMediaType: "STATIC_IMAGE",
    });
    assert.strictEqual(validation.valid, true);
    assert.strictEqual(typeof validation.canonicalAssetHash, "string");
    assert.strictEqual(validation.providerCompatibility.compatible, true);
  }

  {
    const validation = library.validateCharacterIdentity({
      characterId: DEFAULT_CHARACTER_ID,
      providerProfile: createLocalMockProfile(),
      selectedMediaType: "STATIC_IMAGE",
      requireIdentityLock: true,
      requestedQualityTier: QUALITY_TIERS.PRODUCTION,
    });
    assert.strictEqual(validation.valid, false);
    assert.strictEqual(
      validation.reasons.some((reason) => reason.includes("does not satisfy required quality tier PRODUCTION")),
      true
    );
  }

  {
    const compatibility = library.isProviderCompatible({
      characterId: DEFAULT_CHARACTER_ID,
      providerProfile: createOpenAiSceneProfile(),
      selectedMediaType: "STATIC_IMAGE",
    });
    assert.strictEqual(compatibility.compatible, true);
    assert.strictEqual(compatibility.requestedQualityTier, QUALITY_TIERS.PRODUCTION);
  }

  {
    assert.strictEqual(
      inferRequestedQualityTier({ adapterOverride: "local_mock", selectedMediaType: "STATIC_IMAGE" }),
      QUALITY_TIERS.PROTOTYPE
    );
    assert.strictEqual(
      inferRequestedQualityTier({ selectedMediaType: "SHORT_ANIMATION" }),
      QUALITY_TIERS.CINEMATIC
    );
    assert.strictEqual(
      inferRequestedQualityTier({ selectedMediaType: "VIDEO" }),
      QUALITY_TIERS.HERO
    );
  }

  {
    const audit = await auditYimmaPoses({
      projectRoot: path.resolve(__dirname, "..", ".."),
    });
    assert.strictEqual(audit.rows.length, 5);

    const pointRight = audit.rows.find((row) => row.poseId === "point_right");
    assert(pointRight);
    assert.strictEqual(pointRight.validForProduction, true);
    assert.strictEqual(
      pointRight.sha256,
      "b9ec084924df6ea71fb25607ae852afefe573d80791c301ad1755b7b510ea767"
    );

    const missingIdle = audit.rows.find((row) => row.poseId === "idle");
    assert(missingIdle);
    assert.strictEqual(missingIdle.validForProduction, false);
    assert.strictEqual(missingIdle.detectedFormat, null);
    assert.strictEqual(missingIdle.hasAlpha, false);
    assert.strictEqual(missingIdle.hasTransparentPixels, false);
    assert.strictEqual(missingIdle.errorCode, "POSE_ASSET_MISSING");

    for (const poseId of ["brush", "celebrate", "look_right"]) {
      const row = audit.rows.find((entry) => entry.poseId === poseId);
      assert(row);
      assert.strictEqual(row.validForProduction, true);
      assert.strictEqual(row.detectedFormat, "png");
      assert.strictEqual(row.hasAlpha, true);
      assert.strictEqual(row.hasTransparentPixels, true);
      assert.strictEqual(row.errorCode, null);
    }
  }
}

module.exports = {
  runCharacterAssetLibraryTests,
};

if (require.main === module) {
  Promise.resolve()
    .then(() => runCharacterAssetLibraryTests())
    .then(() => {
      console.log("Character Asset Library tests PASS");
    })
    .catch((error) => {
      console.error("Character Asset Library tests FAIL");
      console.error(error instanceof Error ? error.stack || error.message : error);
      process.exit(1);
    });
}
