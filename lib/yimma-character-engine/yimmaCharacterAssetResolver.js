"use strict";

const { createStudioAssetRegistry } = require("../yimma-studio/asset-registry");
const { createStudioAssetQueryService } = require("../yimma-studio/asset-query");
const { createAssetEntityCompositionRepository, evaluateCompositionConstraint } = require("../yimma-studio/asset-entity-composition");
const { isExplicitLegacy } = require("./characterLibraryAudit");

function minimalAsset(asset) {
  if (!asset) return null;
  const result = {
    assetId: asset.assetId,
    category: asset.category,
    semanticName: asset.semanticName,
    version: asset.version,
    path: asset.path,
    format: asset.format,
    editoriallyApproved: asset.editoriallyApproved,
    technicallyUsable: asset.technicallyUsable,
    productionEligible: asset.productionEligible,
    preferred: asset.preferred,
    sha256: asset.sha256,
    aliases: [...(asset.aliases || [])],
  };
  if (asset.entityComposition) result.entityComposition = JSON.parse(JSON.stringify(asset.entityComposition));
  return result;
}

function createYimmaCharacterAssetResolver(options = {}) {
  const registryService = options.registryService || createStudioAssetRegistry(options);
  const queryService = options.queryService || createStudioAssetQueryService({ ...options, assetRegistry: registryService });
  const compositionRepository = options.entityCompositionRepository || registryService.entityCompositionRepository || createAssetEntityCompositionRepository(options);

  function resolve(category, semanticName, compositionConstraint = null) {
    const candidates = queryService.queryAssets({
      category,
      characterId: "yimma",
      semanticName,
      exactSemanticNameOnly: true,
      approvedOnly: true,
      productionReadyOnly: true,
      preferPreferredVersion: true,
      rankByVersion: true,
    });
    const productionEligible = candidates.filter((asset) => asset.technicallyUsable && asset.productionEligible && asset.editoriallyApproved && !isExplicitLegacy(asset));
    if (productionEligible.length === 0) return { resolved: false, code: `YIMMA_${category.toUpperCase()}_NOT_PRODUCTION_ELIGIBLE`, semanticName, candidates: candidates.map(minimalAsset) };
    const assessed = productionEligible.map((asset) => {
      const entityComposition = registryService.getAssetEntityComposition
        ? registryService.getAssetEntityComposition(asset.assetId)
        : compositionRepository.getAssetComposition(asset.assetId);
      const compatibility = compositionConstraint
        ? evaluateCompositionConstraint(entityComposition, compositionConstraint)
        : { compatible: true, code: "COMPOSITION_CONSTRAINT_NOT_REQUESTED", diagnostics: [] };
      return { asset: { ...asset, entityComposition }, compatibility };
    });
    const eligible = assessed.filter((item) => item.compatibility.compatible);
    if (eligible.length === 0) {
      return {
        resolved: false,
        code: `YIMMA_${category.toUpperCase()}_ENTITY_COMPOSITION_INCOMPATIBLE`,
        semanticName,
        candidates: assessed.map((item) => ({ ...minimalAsset(item.asset), compositionCompatibility: item.compatibility })),
      };
    }
    const winner = eligible[0];
    return { resolved: true, asset: minimalAsset(winner.asset), resolutionReason: winner.asset.resolutionReason, candidateCount: eligible.length, compositionCompatibility: winner.compatibility };
  }

  function resolveCanonicalIdentity(assetId = "canonical_front_v1") {
    let asset;
    try { asset = registryService.getAssetById(assetId); } catch { return { resolved: false, code: "YIMMA_CANONICAL_IDENTITY_NOT_FOUND", assetId }; }
    if (asset.characterId !== "yimma" || asset.category !== "canonical") return { resolved: false, code: "YIMMA_CANONICAL_IDENTITY_MISMATCH", assetId };
    if (!asset.editoriallyApproved || !asset.technicallyUsable || !asset.productionEligible || isExplicitLegacy(asset)) return { resolved: false, code: "YIMMA_CANONICAL_IDENTITY_NOT_PRODUCTION_ELIGIBLE", assetId };
    return { resolved: true, asset: minimalAsset(asset) };
  }

  function resolveAnimationEvidence(poseSemantic) {
    const registry = registryService.loadRegistry();
    const semantics = new Set([poseSemantic, `animation_${poseSemantic}`]);
    const candidates = registry.assets.filter((asset) => asset.category === "animation" && semantics.has(asset.semanticName)).sort((a, b) => Boolean(b.preferred) - Boolean(a.preferred) || Number(b.version || 0) - Number(a.version || 0) || a.assetId.localeCompare(b.assetId));
    const selected = candidates.find((asset) => asset.editoriallyApproved && asset.technicallyUsable && asset.productionEligible && !isExplicitLegacy(asset));
    return { resolved: Boolean(selected), asset: minimalAsset(selected), candidates: candidates.map(minimalAsset), code: selected ? null : "YIMMA_ANIMATION_NOT_PRODUCTION_ELIGIBLE" };
  }

  return {
    resolvePose: (semanticName, compositionConstraint = null) => resolve("pose", semanticName, compositionConstraint),
    resolveExpression: (semanticName) => resolve("expression", semanticName),
    resolveCanonicalIdentity,
    resolveAnimationEvidence,
    registryService,
    queryService,
  };
}

module.exports = { minimalAsset, createYimmaCharacterAssetResolver };
