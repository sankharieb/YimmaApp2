"use strict";

const crypto = require("crypto");
const { createStudioAssetRegistry } = require("../yimma-studio/asset-registry");
const { YIMMA_PROTECTED_TRAITS, YIMMA_FORBIDDEN_IDENTITY_CHANGES, CHARACTER_LOCK_VERSION, PROTECTED_TRAIT_SET_VERSION } = require("../production-scene-renderer/canonicalCharacterLock");

const CHARACTER_DEFINITION_VERSION = "1.0.0";

function stableHash(value) {
  return crypto.createHash("sha256").update(JSON.stringify(value)).digest("hex");
}

function buildYimmaCharacterDefinition(options = {}) {
  const registryService = options.registryService || createStudioAssetRegistry(options);
  const assets = registryService.loadRegistry().assets;
  const canonicalAssets = assets.filter((asset) => asset.characterId === "yimma" && asset.category === "canonical" && asset.editoriallyApproved && asset.technicallyUsable && asset.productionEligible).sort((a, b) => a.assetId.localeCompare(b.assetId));
  const primary = canonicalAssets.find((asset) => asset.assetId === "canonical_front_v1");
  if (!primary) throw new Error("YIMMA_CANONICAL_FRONT_NOT_PRODUCTION_ELIGIBLE");
  const poses = assets.filter((asset) => asset.characterId === "yimma" && asset.category === "pose" && asset.editoriallyApproved && asset.technicallyUsable && asset.productionEligible).sort((a, b) => a.semanticName.localeCompare(b.semanticName) || a.assetId.localeCompare(b.assetId));
  const expressions = assets.filter((asset) => asset.characterId === "yimma" && asset.category === "expression" && asset.editoriallyApproved && asset.technicallyUsable && asset.productionEligible).sort((a, b) => a.semanticName.localeCompare(b.semanticName) || a.assetId.localeCompare(b.assetId));
  const evidence = canonicalAssets.map((asset) => ({ assetId: asset.assetId, semanticName: asset.semanticName, sha256: asset.sha256 }));
  return {
    contractName: "YimmaCharacterDefinition",
    schemaVersion: "1.0.0",
    characterId: "yimma",
    characterDefinitionVersion: CHARACTER_DEFINITION_VERSION,
    canonicalIdentityAssetIds: canonicalAssets.map((asset) => asset.assetId),
    primaryCanonicalIdentityAssetId: primary.assetId,
    canonicalFingerprint: primary.sha256,
    canonicalEvidenceSetFingerprint: stableHash(evidence),
    canonicalEvidence: evidence,
    canonicalCharacterLockCompatibility: { characterLockVersion: CHARACTER_LOCK_VERSION, protectedTraitSetVersion: PROTECTED_TRAIT_SET_VERSION },
    visualIdentityRules: {
      paletteRules: ["preserve canonical pink body", "preserve canonical lighter belly", "no hue or saturation drift"],
      proportionRules: ["preserve canonical head-to-body ratio", "preserve limb and tail proportions"],
      faceRules: ["preserve face geometry and canonical facial proportions", "preserve mouth shape language"],
      eyeRules: ["preserve eye geometry, placement, and pupil/iris treatment"],
      gillRules: ["preserve gill count, placement, shape, and arrangement"],
      appendageRules: ["preserve appendage arrangement and limb proportions"],
      bodySilhouetteRules: ["preserve head, torso, body silhouette, and tail language"],
      surfaceMaterialRules: ["preserve canonical soft illustrated surface and material appearance"],
    },
    protectedTraits: [...YIMMA_PROTECTED_TRAITS],
    allowedVariation: ["approved semantic pose", "approved expression", "orientation", "attention target", "screen position", "scale within scene constraints", "explicitly planned action motion"],
    forbiddenVariation: [...YIMMA_FORBIDDEN_IDENTITY_CHANGES, "canonical fingerprint substitution", "unapproved asset substitution", "production-ineligible asset substitution", "legacy asset substitution"],
    supportedPoses: [...new Set(poses.map((asset) => asset.semanticName))].sort(),
    supportedExpressions: [...new Set(expressions.map((asset) => asset.semanticName))].sort(),
    supportedActions: ["IDLE", "LOOK_AT_LEARNER", "LOOK_AT_OBJECT", "POINT_RIGHT", "CELEBRATE", "DEMONSTRATE", "ENCOURAGE", "GUIDE_ATTENTION", "BRUSH_HAIR", "OBSERVE_ACTION"],
    continuityRequirements: ["same characterId", "same canonicalFingerprint", "same characterDefinitionVersion", "production-eligible resolved assets", "stable continuityId", "approved previous-frame evidence when supplied"],
  };
}

function validateYimmaCharacterDefinition(definition) {
  const errors = [];
  if (definition?.contractName !== "YimmaCharacterDefinition") errors.push("YIMMA_CHARACTER_DEFINITION_CONTRACT_INVALID");
  if (definition?.characterId !== "yimma") errors.push("YIMMA_CHARACTER_ID_INVALID");
  if (!Array.isArray(definition?.canonicalIdentityAssetIds) || definition.canonicalIdentityAssetIds.length === 0) errors.push("YIMMA_CANONICAL_IDENTITY_REQUIRED");
  if (!/^[a-f0-9]{64}$/.test(definition?.canonicalFingerprint || "")) errors.push("YIMMA_CANONICAL_FINGERPRINT_INVALID");
  if (!Array.isArray(definition?.protectedTraits) || definition.protectedTraits.length === 0) errors.push("YIMMA_PROTECTED_TRAITS_REQUIRED");
  if (!Array.isArray(definition?.forbiddenVariation) || definition.forbiddenVariation.length === 0) errors.push("YIMMA_FORBIDDEN_VARIATION_REQUIRED");
  return { valid: errors.length === 0, errors };
}

module.exports = { CHARACTER_DEFINITION_VERSION, stableHash, buildYimmaCharacterDefinition, validateYimmaCharacterDefinition };
