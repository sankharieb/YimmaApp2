"use strict";

const LAYER_ROLES = Object.freeze(["CHARACTER_BASE", "BODY_BACK", "HAND_BACK", "EXTERNAL_OBJECT", "HAND_FRONT", "BODY_FRONT", "FOREGROUND"]);
const DECOMPOSITION_STATUSES = Object.freeze(["AVAILABLE", "BLOCKED_GRIP_DECOMPOSITION_NOT_AVAILABLE"]);

function normalizedBoundsValid(bounds) {
  return bounds && Number.isFinite(bounds.x) && Number.isFinite(bounds.y) && Number.isFinite(bounds.width) && Number.isFinite(bounds.height)
    && bounds.x >= 0 && bounds.y >= 0 && bounds.width > 0 && bounds.height > 0
    && bounds.x + bounds.width <= 1 && bounds.y + bounds.height <= 1;
}

function validateOcclusionRegion(region, assetId) {
  const errors = [];
  if (!region || typeof region !== "object") return { valid: false, errors: ["OCCLUSION_REGION_INVALID"] };
  if (region.assetId !== assetId || typeof region.regionId !== "string" || !region.regionId) errors.push("OCCLUSION_REGION_INVALID");
  if (typeof region.semanticRegion !== "string" || !region.semanticRegion) errors.push("OCCLUSION_REGION_INVALID");
  if (!LAYER_ROLES.includes(region.layerRole)) errors.push("OCCLUSION_LAYER_ROLE_INVALID");
  if (!normalizedBoundsValid(region.normalizedBounds)) errors.push("OCCLUSION_REGION_INVALID");
  if (region.pixelSourcePolicy !== "REUSE_SOURCE_PIXELS_ONLY") errors.push("SYNTHETIC_ANATOMY_PROHIBITED");
  if (["HAND_BACK", "HAND_FRONT"].includes(region.layerRole)
    && (typeof region.layerPath !== "string" || !/^[a-f0-9]{64}$/.test(region.layerSha256 || ""))) errors.push("OCCLUSION_LAYER_SOURCE_INVALID");
  return { valid: errors.length === 0, errors: [...new Set(errors)] };
}

function validateInteractionOcclusionMetadata(metadata, reference) {
  const errors = [];
  if (!metadata || metadata.contractName !== "AssetInteractionOcclusionMetadata" || typeof metadata.metadataVersion !== "string") errors.push("OCCLUSION_METADATA_INVALID");
  if (metadata?.assetId !== reference?.assetId) errors.push("OCCLUSION_METADATA_INVALID");
  if (metadata?.assetSha256 !== reference?.sha256) errors.push("OCCLUSION_METADATA_ASSET_HASH_MISMATCH");
  if (!DECOMPOSITION_STATUSES.includes(metadata?.decompositionAssessment?.status)) errors.push("OCCLUSION_METADATA_INVALID");
  for (const region of metadata?.regions || []) errors.push(...validateOcclusionRegion(region, metadata.assetId).errors);
  if (metadata?.syntheticAnatomyCreated !== false) errors.push("SYNTHETIC_ANATOMY_PROHIBITED");
  if (metadata?.decompositionAssessment?.status === "AVAILABLE") {
    if (metadata?.baseLayer?.layerRole !== "CHARACTER_BASE" || typeof metadata?.baseLayer?.layerPath !== "string" || !/^[a-f0-9]{64}$/.test(metadata?.baseLayer?.layerSha256 || "")) errors.push("OCCLUSION_LAYER_SOURCE_INVALID");
    if (!(metadata.regions || []).some((region) => region.semanticRegion === "EMPTY_HANDLE_CHANNEL")) errors.push("EMPTY_HANDLE_CHANNEL_MISSING");
  }
  return { valid: errors.length === 0, errors: [...new Set(errors)] };
}

function validateInteractionOcclusionContract(contract) {
  const errors = [];
  if (!contract || contract.contractName !== "InteractionOcclusionRelationship") errors.push("OCCLUSION_RELATIONSHIP_INVALID");
  if (typeof contract?.relationship !== "string" || typeof contract?.actorEntityId !== "string" || typeof contract?.targetEntityId !== "string") errors.push("OCCLUSION_RELATIONSHIP_INVALID");
  if (!Array.isArray(contract?.layering) || contract.layering.some((role) => !LAYER_ROLES.includes(role))) errors.push("OCCLUSION_LAYER_ORDER_INVALID");
  if (contract?.requiresPartialObjectOcclusion) {
    const objectIndex = contract.layering.indexOf("EXTERNAL_OBJECT");
    if (!contract.layering.includes("CHARACTER_BASE") || objectIndex <= 0 || objectIndex >= contract.layering.length - 1) errors.push("OCCLUSION_LAYER_ORDER_INVALID");
  }
  return { valid: errors.length === 0, errors: [...new Set(errors)] };
}

module.exports = { LAYER_ROLES, DECOMPOSITION_STATUSES, normalizedBoundsValid, validateOcclusionRegion, validateInteractionOcclusionMetadata, validateInteractionOcclusionContract };
