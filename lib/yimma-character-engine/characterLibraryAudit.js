"use strict";

const { createStudioAssetRegistry } = require("../yimma-studio/asset-registry");

const CHARACTER_CATEGORIES = Object.freeze(["canonical", "pose", "expression"]);

function stableAsset(asset) {
  return {
    assetId: asset.assetId,
    category: asset.category,
    semanticName: asset.semanticName,
    version: asset.version,
    path: asset.path,
    format: asset.format,
    aliases: [...(asset.aliases || [])].sort(),
    editoriallyApproved: asset.editoriallyApproved,
    technicallyUsable: asset.technicallyUsable,
    productionEligible: asset.productionEligible,
    preferred: asset.preferred,
    sha256: asset.sha256 || null,
  };
}

function sortAssets(assets) {
  return assets.map(stableAsset).sort((left, right) => left.category.localeCompare(right.category) || left.semanticName.localeCompare(right.semanticName) || left.assetId.localeCompare(right.assetId));
}

function isExplicitLegacy(asset) {
  return asset.legacy === true || (asset.tags || []).map((tag) => String(tag).toLowerCase()).includes("legacy");
}

function duplicateSemanticDefinitions(assets) {
  const groups = new Map();
  for (const asset of assets) {
    const key = `${asset.category}:${asset.semanticName}`;
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(asset.assetId);
  }
  return [...groups.entries()]
    .filter(([, assetIds]) => assetIds.length > 1)
    .map(([key, assetIds]) => {
      const [category, semanticName] = key.split(":");
      return { category, semanticName, assetIds: [...assetIds].sort() };
    })
    .sort((left, right) => left.category.localeCompare(right.category) || left.semanticName.localeCompare(right.semanticName));
}

function summarizeCategory(assets) {
  return {
    total: assets.length,
    editoriallyApproved: assets.filter((asset) => asset.editoriallyApproved).length,
    technicallyUsable: assets.filter((asset) => asset.technicallyUsable).length,
    productionEligible: assets.filter((asset) => asset.productionEligible).length,
    preferred: assets.filter((asset) => asset.preferred).length,
    semanticNames: [...new Set(assets.map((asset) => asset.semanticName))].sort(),
    assets: sortAssets(assets),
  };
}

function buildYimmaCharacterLibraryAudit(options = {}) {
  const registryService = options.registryService || createStudioAssetRegistry(options);
  const registry = registryService.loadRegistry();
  const unresolved = registryService.loadUnresolvedAssets();
  const yimmaAssets = registry.assets.filter((asset) => asset.characterId === "yimma" && CHARACTER_CATEGORIES.includes(asset.category));
  const canonical = yimmaAssets.filter((asset) => asset.category === "canonical");
  const poses = yimmaAssets.filter((asset) => asset.category === "pose");
  const expressions = yimmaAssets.filter((asset) => asset.category === "expression");
  const animations = registry.assets.filter((asset) => asset.category === "animation");
  const characterReferences = registry.assets.filter((asset) => asset.characterId === "yimma" && asset.category === "character");
  const unresolvedMascot = (unresolved.unresolvedAssets || []).filter((asset) => String(asset.path || "").replace(/\\/g, "/").startsWith("assets/mascot/"));
  const aliases = yimmaAssets.filter((asset) => (asset.aliases || []).length > 0).map((asset) => ({ assetId: asset.assetId, category: asset.category, semanticName: asset.semanticName, aliases: [...asset.aliases].sort() })).sort((a, b) => a.assetId.localeCompare(b.assetId));
  const legacy = yimmaAssets.filter(isExplicitLegacy);
  const unusable = yimmaAssets.filter((asset) => !asset.technicallyUsable);
  const ineligible = yimmaAssets.filter((asset) => !asset.productionEligible);
  return {
    contractName: "YimmaCharacterLibraryAudit",
    schemaVersion: "1.0.0",
    characterId: "yimma",
    sourceRegistryVersion: registry.registryVersion,
    sourceRegistryGeneratedAt: registry.generatedAt,
    deterministic: true,
    canonical: summarizeCategory(canonical),
    poses: summarizeCategory(poses),
    expressions: summarizeCategory(expressions),
    animations: summarizeCategory(animations),
    characterReferences: summarizeCategory(characterReferences),
    knownSemanticNames: [...new Set(yimmaAssets.map((asset) => asset.semanticName))].sort(),
    aliases,
    duplicateSemanticDefinitions: duplicateSemanticDefinitions(yimmaAssets),
    explicitLegacyAssets: sortAssets(legacy),
    technicallyUnusableAssets: sortAssets(unusable),
    productionIneligibleAssets: sortAssets(ineligible),
    unresolvedMascotAssets: unresolvedMascot.map((asset) => ({ path: asset.path, reason: asset.reason, detectedCategory: asset.detectedCategory })).sort((a, b) => a.path.localeCompare(b.path)),
    classificationNotes: [
      "Studio registry metadata is authoritative.",
      "No asset is labeled legacy unless registry metadata or tags explicitly say legacy.",
      "Animation records are reported as discovered but are not assumed to belong to Yimma because current records have no characterId.",
    ],
  };
}

module.exports = { CHARACTER_CATEGORIES, isExplicitLegacy, buildYimmaCharacterLibraryAudit };
