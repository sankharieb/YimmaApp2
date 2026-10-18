"use strict";

const fs = require("fs");
const path = require("path");
const { LEARNER_ASSET_CATEGORIES, validateLearnerAssetSafety } = require("./learner-reference-pack");
const { createAssetEntityCompositionRepository } = require("./asset-entity-composition");

const STUDIO_REGISTRY_VERSION = "1.0.0";
const DEFAULT_REGISTRY_RELATIVE_PATH = "assets/yimma-studio/asset-registry.json";
const DEFAULT_UNRESOLVED_RELATIVE_PATH = "assets/yimma-studio/unresolved-assets.json";
const DEFAULT_AUDIT_REPORT_RELATIVE_PATH = "assets/yimma-studio/asset-audit-report.json";

const REQUIRED_ASSET_FIELDS = Object.freeze([
  "assetId",
  "category",
  "semanticName",
  "semanticMeaning",
  "version",
  "path",
  "format",
  "tags",
  "approved",
  "editoriallyApproved",
  "technicallyUsable",
  "productionEligible",
  "productionReady",
  "fileExists",
  "filenameExtension",
  "extensionMatchesDetectedFormat",
  "transparencyStatus",
  "aliases",
]);

function clone(value) {
  return JSON.parse(JSON.stringify(value));
}

function ensureArray(value) {
  return Array.isArray(value) ? value : [];
}

function isRelativePath(filePath) {
  if (typeof filePath !== "string" || filePath.trim().length === 0) {
    return false;
  }
  return !path.isAbsolute(filePath) && !filePath.includes(":\\") && !filePath.includes(":/");
}

function validateAssetEntry(entry) {
  for (const field of REQUIRED_ASSET_FIELDS) {
    if (!(field in entry)) {
      throw new Error(`[yimma-studio] Asset entry missing required field '${field}' for ${entry.assetId || "unknown_asset"}`);
    }
  }
  if (!isRelativePath(entry.path)) {
    throw new Error(`[yimma-studio] Asset path must be repository-relative: ${entry.assetId}`);
  }
  if (!Array.isArray(entry.tags) || !Array.isArray(entry.aliases)) {
    throw new Error(`[yimma-studio] Asset tags and aliases must be arrays: ${entry.assetId}`);
  }
  if (LEARNER_ASSET_CATEGORIES.includes(entry.category)) {
    const learnerSafety = validateLearnerAssetSafety(entry);
    if (entry.productionEligible === true && !learnerSafety.valid) {
      throw new Error(`[yimma-studio] Unsafe learner asset cannot be production eligible: ${entry.assetId}`);
    }
  }
}

function validateRegistryShape(registry) {
  if (!registry || typeof registry !== "object") {
    throw new Error("[yimma-studio] Asset registry is missing or invalid.");
  }
  if (!Array.isArray(registry.assets)) {
    throw new Error("[yimma-studio] Asset registry must contain an assets array.");
  }
  const seenAssetIds = new Set();
  for (const asset of registry.assets) {
    validateAssetEntry(asset);
    if (seenAssetIds.has(asset.assetId)) {
      throw new Error(`[yimma-studio] Duplicate assetId detected: ${asset.assetId}`);
    }
    seenAssetIds.add(asset.assetId);
  }
}

function createStudioAssetRegistry(options = {}) {
  const projectRoot = path.resolve(options.projectRoot || process.cwd());
  const entityCompositionRepository = options.entityCompositionRepository || createAssetEntityCompositionRepository({ ...options, projectRoot });
  const registryPath = path.resolve(projectRoot, options.registryPath || DEFAULT_REGISTRY_RELATIVE_PATH);
  const unresolvedPath = path.resolve(projectRoot, options.unresolvedPath || DEFAULT_UNRESOLVED_RELATIVE_PATH);
  const auditReportPath = path.resolve(projectRoot, options.auditReportPath || DEFAULT_AUDIT_REPORT_RELATIVE_PATH);

  function loadRegistry() {
    if (!fs.existsSync(registryPath)) {
      return {
        registryVersion: STUDIO_REGISTRY_VERSION,
        generatedAt: null,
        assets: [],
      };
    }
    const registry = JSON.parse(fs.readFileSync(registryPath, "utf8"));
    validateRegistryShape(registry);
    return clone(registry);
  }

  function loadUnresolvedAssets() {
    if (!fs.existsSync(unresolvedPath)) {
      return {
        generatedAt: null,
        unresolvedAssets: [],
      };
    }
    return clone(JSON.parse(fs.readFileSync(unresolvedPath, "utf8")));
  }

  function loadAuditReport() {
    if (!fs.existsSync(auditReportPath)) {
      return {
        generatedAt: null,
        countsByCategory: {},
        warnings: [],
      };
    }
    return clone(JSON.parse(fs.readFileSync(auditReportPath, "utf8")));
  }

  function listAssets(filters = {}) {
    const registry = loadRegistry();
    return registry.assets.filter((asset) => {
      if (filters.category && asset.category !== filters.category) {
        return false;
      }
      if (filters.characterId && asset.characterId !== filters.characterId) {
        return false;
      }
      if (filters.companionId && asset.companionId !== filters.companionId) {
        return false;
      }
      if (filters.semanticName && asset.semanticName !== filters.semanticName) {
        return false;
      }
      return true;
    });
  }

  function getAssetById(assetId) {
    const asset = listAssets().find((entry) => entry.assetId === assetId);
    if (!asset) {
      throw new Error(`[yimma-studio] Asset not found: ${assetId}`);
    }
    return clone(asset);
  }

  function getAssetEntityComposition(assetId) {
    getAssetById(assetId);
    return entityCompositionRepository.getAssetComposition(assetId);
  }

  function getAbsoluteAssetPath(relativePath) {
    if (!isRelativePath(relativePath)) {
      throw new Error(`[yimma-studio] Studio paths must remain repository-relative: ${relativePath}`);
    }
    return path.resolve(projectRoot, relativePath);
  }

  function summarize() {
    const registry = loadRegistry();
    const countsByCategory = {};
    let approvedCount = 0;
    let productionReadyCount = 0;
    let editoriallyApprovedCount = 0;
    let technicallyUsableCount = 0;
    let productionEligibleCount = 0;
    for (const asset of registry.assets) {
      countsByCategory[asset.category] = (countsByCategory[asset.category] || 0) + 1;
      if (asset.approved) {
        approvedCount += 1;
      }
      if (asset.editoriallyApproved) {
        editoriallyApprovedCount += 1;
      }
      if (asset.technicallyUsable) {
        technicallyUsableCount += 1;
      }
      if (asset.productionEligible) {
        productionEligibleCount += 1;
      }
      if (asset.productionReady) {
        productionReadyCount += 1;
      }
    }
    return {
      assetCount: registry.assets.length,
      countsByCategory,
      approvedCount,
      editoriallyApprovedCount,
      technicallyUsableCount,
      productionEligibleCount,
      productionReadyCount,
      unresolvedCount: ensureArray(loadUnresolvedAssets().unresolvedAssets).length,
    };
  }

  return {
    loadRegistry,
    loadUnresolvedAssets,
    loadAuditReport,
    listAssets,
    getAssetById,
    getAssetEntityComposition,
    getAbsoluteAssetPath,
    summarize,
    validateRegistry: () => validateRegistryShape(loadRegistry()),
    paths: {
      registryPath,
      unresolvedPath,
      auditReportPath,
    },
    _internal: {
      projectRoot,
      validateAssetEntry,
      validateRegistryShape,
      isRelativePath,
    },
    entityCompositionRepository,
  };
}

module.exports = {
  STUDIO_REGISTRY_VERSION,
  DEFAULT_REGISTRY_RELATIVE_PATH,
  DEFAULT_UNRESOLVED_RELATIVE_PATH,
  DEFAULT_AUDIT_REPORT_RELATIVE_PATH,
  REQUIRED_ASSET_FIELDS,
  createStudioAssetRegistry,
};
