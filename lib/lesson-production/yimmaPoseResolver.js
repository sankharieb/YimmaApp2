"use strict";

const fs = require("fs");
const path = require("path");
const sharp = require("sharp");
const { createStudioAssetQueryService } = require("../yimma-studio/asset-query");

const SCENE_SEMANTIC_POSES = Object.freeze({
  1: "idle",
  2: "point_right",
  3: "brush_hair",
  4: "brush_hair",
  5: "point_right",
  6: "celebrate",
});

function createPoseAssetError(code, message, details = {}) {
  const error = new Error(message);
  error.code = code;
  error.details = details;
  return error;
}

function normalizeSemanticName(value) {
  return String(value || "")
    .trim()
    .toLowerCase()
    .replace(/[-\s]+/g, "_");
}

function isExactSemanticMatch(asset, semanticPose) {
  const requested = normalizeSemanticName(semanticPose);
  return (
    normalizeSemanticName(asset.semanticName) === requested ||
    (asset.aliases || []).some((alias) => normalizeSemanticName(alias) === requested)
  );
}

function summarizeCandidate(asset) {
  if (!asset) {
    return null;
  }
  return {
    assetId: asset.assetId,
    path: asset.path,
    semanticName: asset.semanticName,
    detectedFormat: asset.format || null,
    hasAlpha: Boolean(asset.hasAlpha),
    hasTransparentPixels: Boolean(asset.hasTransparentPixels),
    editoriallyApproved: Boolean(asset.editoriallyApproved),
    technicallyUsable: Boolean(asset.technicallyUsable),
    productionEligible: Boolean(asset.productionEligible),
    preferred: Boolean(asset.preferred),
    version: asset.version,
  };
}

function countAlphaPixels(rgbaBuffer, info) {
  let transparentPixelCount = 0;
  let visiblePixelCount = 0;

  for (let index = 0; index < rgbaBuffer.length; index += info.channels) {
    const alpha = rgbaBuffer[index + 3];
    if (alpha === 0) {
      transparentPixelCount += 1;
    }
    if (alpha > 0) {
      visiblePixelCount += 1;
    }
  }

  return {
    transparentPixelCount,
    visiblePixelCount,
  };
}

async function validatePoseAsset(posePath, approvedPoseIds = null, approvedPoseId = null) {
  if (!fs.existsSync(posePath)) {
    throw createPoseAssetError("POSE_ASSET_MISSING", `[lessonProduction] Missing pose asset: ${posePath}`, {
      posePath,
      approvedPoseId,
    });
  }
  if (Array.isArray(approvedPoseIds) && !approvedPoseIds.includes(approvedPoseId)) {
    throw createPoseAssetError(
      "POSE_ASSET_NOT_APPROVED",
      `[lessonProduction] Pose is not approved: ${approvedPoseId}`,
      { posePath, approvedPoseId }
    );
  }

  const metadata = await sharp(posePath).metadata();
  if (metadata.format !== "png") {
    throw createPoseAssetError("POSE_ASSET_NOT_PNG", `[lessonProduction] Pose asset must be PNG: ${posePath}`, {
      posePath,
      approvedPoseId,
      detectedFormat: metadata.format || null,
    });
  }
  if (!metadata.width || !metadata.height) {
    throw createPoseAssetError(
      "POSE_ASSET_EMPTY_FOREGROUND",
      `[lessonProduction] Pose asset has invalid dimensions: ${posePath}`,
      { posePath, approvedPoseId, width: metadata.width || 0, height: metadata.height || 0 }
    );
  }
  if (!metadata.hasAlpha) {
    throw createPoseAssetError(
      "POSE_ASSET_NO_ALPHA",
      `[lessonProduction] HARD FAIL: Pose asset has no alpha channel: ${posePath}`,
      { posePath, approvedPoseId }
    );
  }

  const { data, info } = await sharp(posePath).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const alphaMetrics = countAlphaPixels(data, info);
  if (alphaMetrics.transparentPixelCount === 0) {
    throw createPoseAssetError(
      "POSE_ASSET_NO_TRANSPARENCY",
      `[lessonProduction] Pose asset must contain transparent pixels: ${posePath}`,
      { posePath, approvedPoseId }
    );
  }
  if (alphaMetrics.visiblePixelCount === 0) {
    throw createPoseAssetError(
      "POSE_ASSET_EMPTY_FOREGROUND",
      `[lessonProduction] Pose asset has no visible foreground: ${posePath}`,
      { posePath, approvedPoseId }
    );
  }

  return {
    format: metadata.format,
    width: metadata.width,
    height: metadata.height,
    hasAlpha: metadata.hasAlpha,
    hasTransparentPixels: alphaMetrics.transparentPixelCount > 0,
    transparentPixelCount: alphaMetrics.transparentPixelCount,
    visiblePixelCount: alphaMetrics.visiblePixelCount,
  };
}

async function resolveYimmaPoseForScene({ sceneIndex, projectRoot = process.cwd() }) {
  const semanticPose = SCENE_SEMANTIC_POSES[sceneIndex];
  if (!semanticPose) {
    throw createPoseAssetError(
      "POSE_ASSET_MISSING",
      `[lessonProduction] No semantic pose requirement exists for scene ${sceneIndex}`,
      { sceneIndex }
    );
  }

  const queryService = createStudioAssetQueryService({ projectRoot });
  const request = {
    category: "pose",
    semanticName: semanticPose,
    characterId: "yimma",
    approvedOnly: true,
    productionReadyOnly: true,
    preferPreferredVersion: true,
  };
  const exactCandidates = queryService
    .queryAssets(request)
    .filter((asset) => isExactSemanticMatch(asset, semanticPose));

  if (exactCandidates.length === 0) {
    const evaluatedCandidates = queryService
      .queryAssets({ category: "pose", semanticName: semanticPose, characterId: "yimma", preferPreferredVersion: true })
      .filter((asset) => isExactSemanticMatch(asset, semanticPose))
      .map(summarizeCandidate);
    throw createPoseAssetError(
      "POSE_ASSET_NOT_PRODUCTION_ELIGIBLE",
      `[lessonProduction] No production-eligible Studio asset exists for semantic pose: ${semanticPose}`,
      {
        sceneIndex,
        semanticPose,
        approvedPoseId: semanticPose,
        candidatesEvaluated: evaluatedCandidates,
      }
    );
  }

  const asset = exactCandidates[0];
  const assetRegistry = queryService._internal.assetRegistry;
  const absolutePath = assetRegistry.getAbsoluteAssetPath(asset.path);
  let validationDiagnostics;
  try {
    validationDiagnostics = await validatePoseAsset(absolutePath);
  } catch (error) {
    if (error && typeof error === "object") {
      error.details = {
        ...(error.details || {}),
        sceneIndex,
        semanticPose,
        approvedPoseId: semanticPose,
        assetId: asset.assetId,
        relativePath: asset.path,
        candidatesEvaluated: exactCandidates.map(summarizeCandidate),
      };
    }
    throw error;
  }

  return {
    poseId: semanticPose,
    assetId: asset.assetId,
    relativePath: asset.path,
    absolutePath,
    diagnostics: {
      semanticPose,
      resolvedAssetId: asset.assetId,
      relativePath: asset.path,
      detectedFormat: validationDiagnostics.format,
      hasAlpha: validationDiagnostics.hasAlpha,
      hasTransparentPixels: validationDiagnostics.hasTransparentPixels,
      editoriallyApproved: Boolean(asset.editoriallyApproved),
      technicallyUsable: Boolean(asset.technicallyUsable),
      productionEligible: Boolean(asset.productionEligible),
      preferred: Boolean(asset.preferred),
      version: asset.version,
      width: validationDiagnostics.width,
      height: validationDiagnostics.height,
      transparentPixelCount: validationDiagnostics.transparentPixelCount,
      visiblePixelCount: validationDiagnostics.visiblePixelCount,
      requestedPoseId: semanticPose,
      resolvedPoseId: semanticPose,
      fallbackApplied: false,
      fallbackReason: null,
    },
  };
}

module.exports = {
  SCENE_SEMANTIC_POSES,
  resolveYimmaPoseForScene,
  validatePoseAsset,
  createPoseAssetError,
};
