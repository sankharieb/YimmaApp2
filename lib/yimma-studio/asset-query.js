"use strict";

const { createStudioAssetRegistry } = require("./asset-registry");

function normalizeText(value) {
  return String(value || "")
    .trim()
    .toLowerCase()
    .replace(/[-\s]+/g, "_");
}

function ensureArray(value) {
  return Array.isArray(value) ? value : [];
}

function matchScore(asset, request) {
  let score = 0;
  const reasons = [];
  const semanticName = normalizeText(request.semanticName);
  const aliases = ensureArray(asset.aliases).map(normalizeText);
  const tags = ensureArray(asset.tags).map(normalizeText);
  const requestTags = ensureArray(request.tags).map(normalizeText);

  if (normalizeText(asset.semanticName) === semanticName) {
    score += 1000;
    reasons.push("exact semantic match");
  } else if (aliases.includes(semanticName)) {
    score += 700;
    reasons.push("alias semantic match");
  }

  if (asset.category === request.category) {
    score += 500;
    reasons.push("correct category");
  }

  if (request.characterId && asset.characterId === request.characterId) {
    score += 250;
    reasons.push("correct character");
  }

  if (request.companionId && asset.companionId === request.companionId) {
    score += 250;
    reasons.push("correct companion");
  }

  if (request.approvedOnly && asset.editoriallyApproved) {
    score += 200;
    reasons.push("approved");
  }

  if (request.productionReadyOnly && asset.productionEligible) {
    score += 180;
    reasons.push("production-ready");
  }

  if (request.preferPreferredVersion && asset.preferred) {
    score += 160;
    reasons.push("preferred version");
  }

  const matchingTags = requestTags.filter((tag) => tags.includes(tag));
  if (matchingTags.length > 0) {
    score += matchingTags.length * 25;
    reasons.push(`matched tags: ${matchingTags.join(",")}`);
  }

  if (request.rankByVersion !== false) {
    score += Number(asset.version || 0);
  }
  reasons.push(`version ${asset.version}${request.rankByVersion === false ? " preserved without rank boost" : ""}`);

  return {
    score,
    reasons,
  };
}

function createStudioAssetQueryService(options = {}) {
  const assetRegistry = options.assetRegistry || createStudioAssetRegistry(options);

  function queryAssets(request = {}) {
    const registry = assetRegistry.loadRegistry();
    let candidates = registry.assets.filter((asset) => asset.category === request.category);

    if (request.characterId) {
      candidates = candidates.filter((asset) => asset.characterId === request.characterId);
    }
    if (request.companionId) {
      candidates = candidates.filter((asset) => asset.companionId === request.companionId);
    }
    if (request.approvedOnly) {
      candidates = candidates.filter((asset) => asset.editoriallyApproved === true);
    }
    if (request.productionReadyOnly) {
      candidates = candidates.filter((asset) => asset.productionEligible === true);
    }
    if (request.exactSemanticNameOnly) {
      const semanticName = normalizeText(request.semanticName);
      candidates = candidates.filter((asset) => normalizeText(asset.semanticName) === semanticName);
    }

    const ranked = candidates
      .map((asset) => {
        const { score, reasons } = matchScore(asset, request);
        return {
          asset,
          score,
          reasons,
        };
      })
      .filter((entry) => entry.score > 0)
      .sort((left, right) => {
        if (request.preferPreferredVersion && Boolean(right.asset.preferred) !== Boolean(left.asset.preferred)) {
          return right.asset.preferred ? 1 : -1;
        }
        if (right.score !== left.score) {
          return right.score - left.score;
        }
        if (Boolean(right.asset.preferred) !== Boolean(left.asset.preferred)) {
          return right.asset.preferred ? 1 : -1;
        }
        if (request.rankByVersion !== false) {
          return Number(right.asset.version || 0) - Number(left.asset.version || 0);
        }
        return left.asset.assetId.localeCompare(right.asset.assetId);
      });

    return ranked.map((entry) => ({
      ...entry.asset,
      resolutionReason: entry.reasons.join("; "),
      score: entry.score,
    }));
  }

  function resolveAsset(request = {}) {
    const results = queryAssets(request);
    if (results.length === 0) {
      return {
        resolved: false,
        request,
        reason: "NO_APPROVED_ASSET_MATCH",
      };
    }
    const winner = results[0];
    return {
      resolved: true,
      assetId: winner.assetId,
      path: winner.path,
      version: winner.version,
      resolutionReason: winner.resolutionReason,
      fallbackUsed: false,
      asset: winner,
    };
  }

  return {
    queryAssets,
    resolveAsset,
    _internal: {
      assetRegistry,
      normalizeText,
      matchScore,
    },
  };
}

module.exports = {
  createStudioAssetQueryService,
};
