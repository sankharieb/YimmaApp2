"use strict";

const fs = require("fs");
const path = require("path");

const ASSET_ENTITY_COMPOSITION_SCHEMA_VERSION = "1.0.0";
const DEFAULT_CATALOG_PATH = "assets/yimma-studio/asset-entity-composition.v1.json";
const COMPOSITION_TYPES = Object.freeze([
  "CHARACTER_ONLY",
  "CHARACTER_WITH_EMBEDDED_OBJECT",
  "OBJECT_ONLY",
  "ENVIRONMENT_ONLY",
  "MULTI_ENTITY_REFERENCE",
  "UNKNOWN_COMPOSITION",
]);
const ENTITY_TYPES = Object.freeze(["CHARACTER", "LEARNER", "OBJECT", "ENVIRONMENT", "COMPANION", "UNKNOWN"]);
const VISUAL_AUTHORITIES = Object.freeze(["AUTHORITATIVE", "REFERENCE_ONLY", "POSE_GUIDANCE_ONLY"]);
const SEPARABILITY = Object.freeze(["INSEPARABLE", "REPLACEABLE"]);
const INDEPENDENT_COMPOSITION_POLICIES = Object.freeze(["ALLOW_SEPARATE_COMPOSITION", "PROHIBIT_SEPARATE_COMPOSITION"]);
const CONTINUITY_COMPATIBILITY = Object.freeze(["COMPATIBLE", "INCOMPATIBLE_WITH_INDEPENDENT_CONTINUITY", "NOT_APPLICABLE", "UNKNOWN"]);

function clone(value) {
  return JSON.parse(JSON.stringify(value));
}

function validateAssetEntityComposition(record) {
  const errors = [];
  if (record?.contractName !== "AssetEntityComposition") errors.push("ASSET_ENTITY_COMPOSITION_CONTRACT_INVALID");
  if (record?.schemaVersion !== ASSET_ENTITY_COMPOSITION_SCHEMA_VERSION) errors.push("ASSET_ENTITY_COMPOSITION_SCHEMA_INVALID");
  if (typeof record?.assetId !== "string" || !record.assetId) errors.push("ASSET_ENTITY_COMPOSITION_ASSET_ID_REQUIRED");
  if (!COMPOSITION_TYPES.includes(record?.compositionType)) errors.push("ASSET_ENTITY_COMPOSITION_TYPE_INVALID");
  if (!record?.primaryEntity || !ENTITY_TYPES.includes(record.primaryEntity.entityType)) errors.push("ASSET_ENTITY_COMPOSITION_PRIMARY_ENTITY_INVALID");
  if (!VISUAL_AUTHORITIES.includes(record?.primaryEntity?.visualAuthority)) errors.push("ASSET_ENTITY_COMPOSITION_PRIMARY_AUTHORITY_INVALID");
  if (!Array.isArray(record?.embeddedEntities)) errors.push("ASSET_ENTITY_COMPOSITION_EMBEDDED_ENTITIES_REQUIRED");
  for (const embedded of record?.embeddedEntities || []) {
    if (!ENTITY_TYPES.includes(embedded.entityType)) errors.push("EMBEDDED_ENTITY_TYPE_INVALID");
    if (typeof embedded.semanticName !== "string" || !embedded.semanticName) errors.push("EMBEDDED_ENTITY_SEMANTIC_REQUIRED");
    if (!VISUAL_AUTHORITIES.includes(embedded.visualAuthority)) errors.push("EMBEDDED_ENTITY_AUTHORITY_INVALID");
    if (!SEPARABILITY.includes(embedded.separability)) errors.push("EMBEDDED_ENTITY_SEPARABILITY_INVALID");
    if (!INDEPENDENT_COMPOSITION_POLICIES.includes(embedded.independentCompositionPolicy)) errors.push("EMBEDDED_ENTITY_COMPOSITION_POLICY_INVALID");
    if (!CONTINUITY_COMPATIBILITY.includes(embedded.continuityCompatibility)) errors.push("EMBEDDED_ENTITY_CONTINUITY_COMPATIBILITY_INVALID");
    if (embedded.separability === "INSEPARABLE" && embedded.independentCompositionPolicy !== "PROHIBIT_SEPARATE_COMPOSITION") errors.push("INSEPARABLE_ENTITY_MUST_PROHIBIT_SEPARATE_COMPOSITION");
  }
  if (record?.compositionType === "CHARACTER_WITH_EMBEDDED_OBJECT" && !(record.embeddedEntities || []).some((item) => item.entityType === "OBJECT")) errors.push("EMBEDDED_OBJECT_REQUIRED");
  if (["CHARACTER_ONLY", "OBJECT_ONLY", "ENVIRONMENT_ONLY"].includes(record?.compositionType) && (record.embeddedEntities || []).length > 0) errors.push("SINGLE_ENTITY_COMPOSITION_CANNOT_HAVE_EMBEDDED_ENTITIES");
  return { valid: errors.length === 0, errors: [...new Set(errors)] };
}

function unknownComposition(assetId) {
  return {
    contractName: "AssetEntityComposition",
    schemaVersion: ASSET_ENTITY_COMPOSITION_SCHEMA_VERSION,
    assetId,
    primaryEntity: { entityType: "UNKNOWN", entityId: "unknown", semanticName: "unknown", visualAuthority: "REFERENCE_ONLY" },
    compositionType: "UNKNOWN_COMPOSITION",
    embeddedEntities: [],
    resolution: "DEFAULT_FAIL_CLOSED",
  };
}

function evaluateCompositionConstraint(record, constraint = {}) {
  const validation = validateAssetEntityComposition(record);
  if (!validation.valid) return { compatible: false, code: "ASSET_ENTITY_COMPOSITION_INVALID", diagnostics: validation.errors };
  if (record.compositionType === "UNKNOWN_COMPOSITION") return { compatible: false, code: "ASSET_ENTITY_COMPOSITION_UNKNOWN", diagnostics: [] };
  const disallowed = new Set(constraint.disallowedEmbeddedEntitySemantics || []);
  const incompatible = record.embeddedEntities.filter((item) => disallowed.has(item.semanticName)
    && item.independentCompositionPolicy === "PROHIBIT_SEPARATE_COMPOSITION");
  return incompatible.length > 0
    ? { compatible: false, code: "EMBEDDED_ENTITY_ROLE_CONFLICT", diagnostics: incompatible.map((item) => item.semanticName) }
    : { compatible: true, code: "ASSET_ENTITY_COMPOSITION_COMPATIBLE", diagnostics: [] };
}

function createAssetEntityCompositionRepository(options = {}) {
  const projectRoot = path.resolve(options.projectRoot || process.cwd());
  const catalogPath = path.resolve(projectRoot, options.catalogPath || DEFAULT_CATALOG_PATH);

  function loadCatalog() {
    if (!fs.existsSync(catalogPath)) return { contractName: "AssetEntityCompositionCatalog", schemaVersion: ASSET_ENTITY_COMPOSITION_SCHEMA_VERSION, catalogVersion: null, records: [] };
    const catalog = JSON.parse(fs.readFileSync(catalogPath, "utf8"));
    if (catalog.contractName !== "AssetEntityCompositionCatalog" || catalog.schemaVersion !== ASSET_ENTITY_COMPOSITION_SCHEMA_VERSION || !Array.isArray(catalog.records)) throw new Error("ASSET_ENTITY_COMPOSITION_CATALOG_INVALID");
    const seen = new Set();
    for (const record of catalog.records) {
      const validation = validateAssetEntityComposition(record);
      if (!validation.valid) throw new Error(`${record.assetId || "unknown"}:${validation.errors.join(",")}`);
      if (seen.has(record.assetId)) throw new Error(`ASSET_ENTITY_COMPOSITION_DUPLICATE:${record.assetId}`);
      seen.add(record.assetId);
    }
    return clone(catalog);
  }

  function getAssetComposition(assetId) {
    const record = loadCatalog().records.find((item) => item.assetId === assetId);
    return clone(record || unknownComposition(assetId));
  }

  return { loadCatalog, getAssetComposition, evaluateCompositionConstraint, paths: { catalogPath } };
}

module.exports = {
  ASSET_ENTITY_COMPOSITION_SCHEMA_VERSION,
  DEFAULT_CATALOG_PATH,
  COMPOSITION_TYPES,
  ENTITY_TYPES,
  VISUAL_AUTHORITIES,
  SEPARABILITY,
  INDEPENDENT_COMPOSITION_POLICIES,
  CONTINUITY_COMPATIBILITY,
  validateAssetEntityComposition,
  unknownComposition,
  evaluateCompositionConstraint,
  createAssetEntityCompositionRepository,
};
