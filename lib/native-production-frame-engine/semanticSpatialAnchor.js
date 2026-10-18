"use strict";

const ANCHOR_TYPES = Object.freeze(["GRIP", "CONTACT", "ATTACHMENT", "SUPPORT", "BODY_REGION", "OBJECT_REGION", "ORIENTATION_REFERENCE"]);
const CONFIDENCE_STATES = Object.freeze(["HUMAN_AUTHORED", "HUMAN_VERIFIED"]);

function normalizedPointValid(point) {
  return point && Number.isFinite(point.x) && Number.isFinite(point.y)
    && point.x >= 0 && point.x <= 1 && point.y >= 0 && point.y <= 1;
}

function validateSemanticSpatialAnchor(anchor, assetId) {
  const errors = [];
  if (!anchor || typeof anchor !== "object") return { valid: false, errors: ["SEMANTIC_ANCHOR_INVALID"] };
  if (typeof anchor.anchorId !== "string" || !anchor.anchorId) errors.push("SEMANTIC_ANCHOR_INVALID");
  if (anchor.assetId !== assetId) errors.push("SEMANTIC_ANCHOR_INVALID");
  if (!ANCHOR_TYPES.includes(anchor.anchorType)) errors.push("SEMANTIC_ANCHOR_INVALID");
  if (typeof anchor.semanticRegion !== "string" || !anchor.semanticRegion) errors.push("SEMANTIC_ANCHOR_INVALID");
  if (!normalizedPointValid(anchor.normalizedPosition)) errors.push("SEMANTIC_ANCHOR_INVALID");
  if (!CONFIDENCE_STATES.includes(anchor.confidenceState)) errors.push("SEMANTIC_ANCHOR_INVALID");
  return { valid: errors.length === 0, errors: [...new Set(errors)] };
}

function validateSemanticContactRegion(region, assetId) {
  const errors = [];
  if (!region || typeof region !== "object") return { valid: false, errors: ["CONTACT_REGION_MISSING"] };
  if (typeof region.regionId !== "string" || !region.regionId || region.assetId !== assetId) errors.push("SEMANTIC_ANCHOR_INVALID");
  if (typeof region.semanticRegion !== "string" || !region.semanticRegion) errors.push("SEMANTIC_ANCHOR_INVALID");
  if (!normalizedPointValid(region.preferredContactPoint)) errors.push("SEMANTIC_ANCHOR_INVALID");
  const bounds = region.normalizedBounds;
  if (!bounds || !normalizedPointValid({ x: bounds.x, y: bounds.y }) || !Number.isFinite(bounds.width) || !Number.isFinite(bounds.height)
      || bounds.width < 0 || bounds.height < 0 || bounds.x + bounds.width > 1 || bounds.y + bounds.height > 1) errors.push("SEMANTIC_ANCHOR_INVALID");
  if (!Number.isFinite(region.allowedTolerancePx) || region.allowedTolerancePx < 0) errors.push("SEMANTIC_ANCHOR_INVALID");
  return { valid: errors.length === 0, errors: [...new Set(errors)] };
}

function validateAssetSpatialMetadata(metadata, reference) {
  const errors = [];
  if (!metadata || metadata.contractName !== "AssetSemanticSpatialMetadata" || typeof metadata.metadataVersion !== "string") errors.push("SEMANTIC_ANCHOR_INVALID");
  if (metadata?.assetId !== reference?.assetId) errors.push("SEMANTIC_ANCHOR_INVALID");
  if (metadata?.assetSha256 !== reference?.sha256) errors.push("SEMANTIC_ANCHOR_ASSET_HASH_MISMATCH");
  if (metadata?.sourceDimensions?.width !== reference?.width || metadata?.sourceDimensions?.height !== reference?.height) errors.push("SEMANTIC_ANCHOR_INVALID");
  for (const anchor of metadata?.anchors || []) errors.push(...validateSemanticSpatialAnchor(anchor, metadata.assetId).errors);
  for (const region of metadata?.contactRegions || []) errors.push(...validateSemanticContactRegion(region, metadata.assetId).errors);
  return { valid: errors.length === 0, errors: [...new Set(errors)] };
}

function semanticKey(value) { return String(value || "").trim().replace(/[^a-zA-Z0-9]+/g, "_").replace(/^_+|_+$/g, "").toUpperCase(); }

function findAnchor(metadata, anchorType, semanticRegion) {
  return (metadata.anchors || []).find((anchor) => anchor.anchorType === anchorType && anchor.semanticRegion === semanticKey(semanticRegion)) || null;
}

function findContactRegion(metadata, semanticRegion, spatialIntent) {
  const keys = [semanticKey(spatialIntent), semanticKey(semanticRegion)].filter(Boolean);
  return (metadata.contactRegions || []).find((region) => keys.includes(region.semanticRegion)) || null;
}

module.exports = { ANCHOR_TYPES, CONFIDENCE_STATES, normalizedPointValid, semanticKey, validateSemanticSpatialAnchor, validateSemanticContactRegion, validateAssetSpatialMetadata, findAnchor, findContactRegion };
