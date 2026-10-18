"use strict";

const fs = require("fs");
const path = require("path");
const { createStudioAssetRegistry } = require("../yimma-studio/asset-registry");
const { validateCharacterInteractionPrimitiveCatalog } = require("./characterInteractionPrimitive");

const DEFAULT_CATALOG_PATH = "data/character-interaction-primitives/character-interaction-primitives.v1.json";

function clone(value) { return JSON.parse(JSON.stringify(value)); }

function sortAssessments(left, right) {
  return left.priority - right.priority
    || Number(right.asset?.preferred || false) - Number(left.asset?.preferred || false)
    || Number(right.asset?.version || 0) - Number(left.asset?.version || 0)
    || left.assetId.localeCompare(right.assetId);
}

function createCharacterInteractionPrimitiveResolver(options = {}) {
  const projectRoot = path.resolve(options.projectRoot || process.cwd());
  const studioRegistry = options.studioRegistry || createStudioAssetRegistry({ projectRoot });
  const catalog = options.catalog || JSON.parse(fs.readFileSync(path.resolve(projectRoot, options.catalogPath || DEFAULT_CATALOG_PATH), "utf8"));
  const validation = validateCharacterInteractionPrimitiveCatalog(catalog);
  if (!validation.valid) throw new Error(`CHARACTER_INTERACTION_PRIMITIVE_CATALOG_INVALID:${validation.errors.join(",")}`);

  function resolve(requirement) {
    const primitive = catalog.primitives.find((entry) => entry.primitiveId === requirement.primitiveId);
    if (!primitive || primitive.characterType !== requirement.characterType) return { status: "BLOCKED_PRIMITIVE_NOT_AVAILABLE", code: "REUSABLE_INTERACTION_PRIMITIVE_NOT_AVAILABLE", requirement: clone(requirement), primitive: primitive ? clone(primitive) : null, selectedAsset: null, candidates: [] };
    const primitiveErrors = [];
    if (requirement.semanticIntent && !(primitive.supportedIntents || [primitive.semanticIntent]).includes(requirement.semanticIntent)) primitiveErrors.push("SEMANTIC_INTENT_INCOMPATIBLE");
    if (requirement.bodyState && !primitive.supportedBodyState.includes(requirement.bodyState)) primitiveErrors.push("BODY_STATE_INCOMPATIBLE");
    if (requirement.targetRegion && !primitive.supportedTargetRegions.includes(requirement.targetRegion)) primitiveErrors.push("TARGET_REGION_INCOMPATIBLE");
    if (requirement.role && !(primitive.supportedRoles || []).includes(requirement.role)) primitiveErrors.push("ROLE_INCOMPATIBLE");
    if (requirement.externalObjectRequired && !primitive.externalObjectCompatible) primitiveErrors.push("EXTERNAL_OBJECT_INCOMPATIBLE");
    if (requirement.requiredCompositionType && primitive.compositionRequirement !== requirement.requiredCompositionType) primitiveErrors.push("PRIMITIVE_COMPOSITION_REQUIREMENT_MISMATCH");
    if (requirement.hand && !primitive.availableHands.some((hand) => hand.side === requirement.hand.side && hand.state === requirement.hand.state)) primitiveErrors.push("REQUIRED_HAND_STATE_NOT_AVAILABLE");

    const assessments = primitive.assetCandidates.map((candidate) => {
      let asset = null;
      const rejectionCodes = [...candidate.rejectionCodes];
      try { asset = studioRegistry.getAssetById(candidate.assetId); } catch { rejectionCodes.push("STUDIO_ASSET_NOT_FOUND"); }
      const entityComposition = asset ? studioRegistry.getAssetEntityComposition(asset.assetId) : null;
      if (asset && !(asset.editoriallyApproved && asset.technicallyUsable && asset.productionEligible)) rejectionCodes.push("STUDIO_ASSET_NOT_PRODUCTION_ELIGIBLE");
      if (entityComposition && entityComposition.compositionType !== (requirement.requiredCompositionType || primitive.compositionRequirement)) rejectionCodes.push("REQUIRED_COMPOSITION_TYPE_MISMATCH");
      const prohibited = new Set(requirement.prohibitedEmbeddedObjects || []);
      if (entityComposition?.embeddedEntities?.some((entry) => prohibited.has(entry.semanticName))) rejectionCodes.push("EMBEDDED_OBJECT_PROHIBITED");
      if (!candidate.interactionCompatible) rejectionCodes.push("INTERACTION_PRIMITIVE_ASSET_INCOMPATIBLE");
      return {
        assetId: candidate.assetId,
        priority: candidate.priority,
        evidence: candidate.evidence,
        asset: asset ? { assetId: asset.assetId, category: asset.category, semanticName: asset.semanticName, version: asset.version, path: asset.path, sha256: asset.sha256, preferred: asset.preferred, editoriallyApproved: asset.editoriallyApproved, technicallyUsable: asset.technicallyUsable, productionEligible: asset.productionEligible, aliases: [...(asset.aliases || [])], usage: [...(asset.usage || [])], tags: [...(asset.tags || [])] } : null,
        entityComposition,
        compatible: primitiveErrors.length === 0 && rejectionCodes.length === 0,
        rejectionCodes: [...new Set([...primitiveErrors, ...rejectionCodes])].sort(),
      };
    }).sort(sortAssessments);
    const winner = assessments.find((entry) => entry.compatible);
    return winner ? { status: "READY_EXISTING_ASSET", code: null, requirement: clone(requirement), primitive: clone(primitive), selectedAsset: { ...winner.asset, entityComposition: winner.entityComposition }, candidates: assessments }
      : { status: "BLOCKED_PRIMITIVE_NOT_AVAILABLE", code: "REUSABLE_INTERACTION_PRIMITIVE_NOT_AVAILABLE", requirement: clone(requirement), primitive: clone(primitive), selectedAsset: null, candidates: assessments };
  }

  return { resolve, catalog: clone(catalog), studioRegistry };
}

module.exports = { DEFAULT_CHARACTER_INTERACTION_PRIMITIVE_CATALOG_PATH: DEFAULT_CATALOG_PATH, createCharacterInteractionPrimitiveResolver };
