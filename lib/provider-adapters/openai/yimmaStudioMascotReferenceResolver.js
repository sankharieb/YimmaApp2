"use strict";

const crypto = require("crypto");
const fs = require("fs");
const path = require("path");
const { createStudioAssetRegistry } = require("../../yimma-studio/asset-registry");
const { createStudioAssetQueryService } = require("../../yimma-studio/asset-query");

const PRIMARY_CANONICAL_ASSET_ID = "canonical_yimma_canonical_identity_sheet_v1";
const DEFAULT_MAX_REFERENCE_IMAGES = 4;
const YIMMA_IDENTITY_FIDELITY_IMPLEMENTATION_VERSION = "yimma_canonical_identity_sheet_v1";
const YIMMA_IDENTITY_ARCHITECTURE = "canonical_identity_sheet_v1";
const CANONICAL_IDENTITY_SHEET_ROLE = "CANONICAL_IDENTITY_SHEET";
const PROVIDER_ROLE_ENFORCEMENT = "prompt_only";
const ACTION_GUIDE_ELIGIBILITY = Object.freeze({
  ELIGIBLE: "eligible",
  REJECTED: "rejected",
  ABSENT: "absent",
});
const ACTION_GUIDE_REASONS = Object.freeze({
  EXPLICITLY_APPROVED: "EXPLICIT_IDENTITY_SAFE_ACTION_GUIDE_POLICY",
  NOT_EXPLICITLY_APPROVED: "ACTION_CANDIDATE_NOT_EXPLICITLY_IDENTITY_SAFE",
  NO_CANDIDATE: "NO_PRODUCTION_ELIGIBLE_ACTION_CANDIDATE",
});
const DEFAULT_IDENTITY_SAFE_ACTION_GUIDE_POLICY = Object.freeze({});
const IDENTITY_ROLE_ORDER = Object.freeze([
  "IDENTITY_FACE", "IDENTITY_COLOR", "IDENTITY_SKIN_TONE", "IDENTITY_EYES",
  "IDENTITY_GILLS", "IDENTITY_HANDS", "IDENTITY_FEET", "IDENTITY_TAIL",
  "IDENTITY_FACE_NEUTRAL", "IDENTITY_FACE_HAPPY",
]);

// OpenAI receives ordinary image[] parts, not structured per-image roles. Keep
// exactly one identity authority and admit action imagery only through the
// explicit identity-safe action-guide policy.
const REFERENCE_PRIORITY_POLICY = Object.freeze([
  "CANONICAL_IDENTITY",
  "IDENTITY_SAFE_ACTION_GUIDE",
]);

function normalizeSemantic(value) {
  return typeof value === "string" ? value.trim().toLowerCase().replace(/[-\s]+/g, "_") : "";
}

function isRepositoryRelative(value) {
  return typeof value === "string" && value.trim() && !path.isAbsolute(value) && !value.includes(":\\") && !value.includes(":/");
}

function isWithinProject(projectRoot, absolutePath) {
  const relative = path.relative(projectRoot, absolutePath);
  return relative !== "" && !relative.startsWith("..") && !path.isAbsolute(relative);
}

function sha256File(filePath) {
  return crypto.createHash("sha256").update(fs.readFileSync(filePath)).digest("hex");
}

function sortPreferredVersion(left, right) {
  if (Boolean(left.preferred) !== Boolean(right.preferred)) return left.preferred ? -1 : 1;
  if (Number(left.version || 0) !== Number(right.version || 0)) return Number(right.version || 0) - Number(left.version || 0);
  return left.assetId.localeCompare(right.assetId);
}

function readStructuredSemantic(renderRequest, fields) {
  const sceneRequests = Array.isArray(renderRequest?.sceneRequests) ? renderRequest.sceneRequests : [];
  if (sceneRequests.length > 1) {
    const error = new Error(
      `[openaiAdapter] Studio reference resolution requires one sceneRequest; received ${sceneRequests.length}.`
    );
    error.code = "OPENAI_SCENE_FAN_OUT_REQUIRED";
    throw error;
  }
  const scene = sceneRequests[0] || null;
  const containers = [scene, scene?.character, scene?.characterPerformance, scene?.semantics, renderRequest, renderRequest?.character, renderRequest?.semantics].filter(Boolean);
  for (const container of containers) {
    for (const field of fields) {
      const value = normalizeSemantic(container[field]);
      if (value) return value;
    }
  }
  return null;
}

function extractActionSemantic(renderRequest) {
  return readStructuredSemantic(renderRequest, ["poseSemantic", "semanticPose", "actionSemantic", "poseId"]);
}

function extractExpressionSemantic(renderRequest) {
  return readStructuredSemantic(renderRequest, ["expressionSemantic", "expressionId"]);
}

function createYimmaMascotReferencePackageResolver(options = {}) {
  const projectRoot = path.resolve(options.projectRoot || process.cwd());
  const assetRegistry = options.assetRegistry || createStudioAssetRegistry({ projectRoot });
  const queryService = options.queryService || createStudioAssetQueryService({ assetRegistry });
  const identitySafeActionGuidePolicy = options.identitySafeActionGuidePolicy ||
    DEFAULT_IDENTITY_SAFE_ACTION_GUIDE_POLICY;

  function validateAsset(asset, role) {
    if (!asset || !asset.editoriallyApproved || !asset.technicallyUsable || !asset.productionEligible) {
      const error = new Error(`[openaiAdapter] Studio reference is not production eligible: ${asset?.assetId || role}`);
      error.code = "OPENAI_MASCOT_REFERENCE_NOT_ELIGIBLE";
      throw error;
    }
    if (!isRepositoryRelative(asset.path)) {
      const error = new Error(`[openaiAdapter] Studio reference path is not repository-relative: ${asset.assetId}`);
      error.code = "OPENAI_MASCOT_REFERENCE_PATH_INVALID";
      throw error;
    }
    const absolutePath = path.resolve(projectRoot, asset.path);
    if (!isWithinProject(projectRoot, absolutePath) || !fs.existsSync(absolutePath)) {
      const error = new Error(`[openaiAdapter] Studio reference file is missing: ${asset.assetId}`);
      error.code = "OPENAI_MASCOT_REFERENCE_MISSING";
      throw error;
    }
    if (!/^[a-f0-9]{64}$/.test(asset.sha256 || "") || sha256File(absolutePath) !== asset.sha256) {
      const error = new Error(`[openaiAdapter] Studio reference hash mismatch: ${asset.assetId}`);
      error.code = "OPENAI_MASCOT_REFERENCE_HASH_MISMATCH";
      throw error;
    }
    return {
      id: asset.assetId, assetId: asset.assetId, category: asset.category,
      semanticName: asset.semanticName, role, relativePath: asset.path, absolutePath,
      version: asset.version, preferred: asset.preferred === true, sha256: asset.sha256,
      providerRole: asset.providerRole || null,
      identityArchitecture: asset.identityArchitecture || null,
      sourceManifest: asset.sourceManifest || null,
      sourceAssetIds: Array.isArray(asset.sourceAssetIds) ? [...asset.sourceAssetIds] : [],
      sourceAssetSha256s: Array.isArray(asset.sourceAssetSha256s) ? [...asset.sourceAssetSha256s] : [],
    };
  }

  function resolvePrimaryIdentity() {
    let asset;
    try { asset = assetRegistry.getAssetById(PRIMARY_CANONICAL_ASSET_ID); }
    catch (_error) {
      const error = new Error("[openaiAdapter] Missing canonical Yimma reference image");
      error.code = "OPENAI_MASCOT_REFERENCE_MISSING";
      throw error;
    }
    if (
      asset.category !== "canonical" ||
      asset.characterId !== "yimma" ||
      asset.providerRole !== CANONICAL_IDENTITY_SHEET_ROLE
    ) {
      const error = new Error(`[openaiAdapter] Canonical Yimma identity is invalid: ${asset.assetId}`);
      error.code = "OPENAI_MASCOT_REFERENCE_IDENTITY_INVALID";
      throw error;
    }
    return validateAsset(asset, "CANONICAL_IDENTITY");
  }

  function resolveIdentityEvidence() {
    const assets = assetRegistry.loadRegistry().assets.filter((asset) =>
      asset.category === "reference" && asset.characterId === "yimma" &&
      asset.editoriallyApproved === true && asset.technicallyUsable === true &&
      asset.productionEligible === true && IDENTITY_ROLE_ORDER.includes(asset.referenceRole)
    );
    const selected = [];
    for (const role of IDENTITY_ROLE_ORDER) {
      const candidates = assets.filter((asset) => asset.referenceRole === role).sort(sortPreferredVersion);
      if (candidates[0]) selected.push(validateAsset(candidates[0], role));
    }
    return selected;
  }

  function resolveExact(category, semanticName, role) {
    const semantic = normalizeSemantic(semanticName);
    if (!semantic) return null;
    const candidates = queryService.queryAssets({
      category, characterId: "yimma", semanticName: semantic,
      exactSemanticNameOnly: true, approvedOnly: true, productionReadyOnly: true,
      preferPreferredVersion: true, rankByVersion: true,
    });
    return candidates[0] ? validateAsset(candidates[0], role) : null;
  }

  function resolveAction(renderRequest) {
    const semantic = extractActionSemantic(renderRequest);
    return semantic ? resolveExact("pose", semantic, "ACTION_POSE_CANDIDATE") : null;
  }

  function resolveExpression(renderRequest) {
    const semantic = extractExpressionSemantic(renderRequest);
    if (semantic) {
      const exact = resolveExact("expression", semantic, "EXPRESSION");
      if (exact) return exact;
    }
    return resolveExact("expression", "neutral", "EXPRESSION");
  }

  function classifyActionGuide(actionSemantic, candidate) {
    if (!candidate) {
      return {
        status: ACTION_GUIDE_ELIGIBILITY.ABSENT,
        reason: ACTION_GUIDE_REASONS.NO_CANDIDATE,
        candidateAssetId: null,
        reference: null,
      };
    }
    const allowedAssetIds = Array.isArray(identitySafeActionGuidePolicy[actionSemantic])
      ? identitySafeActionGuidePolicy[actionSemantic]
      : [];
    if (!allowedAssetIds.includes(candidate.assetId)) {
      return {
        status: ACTION_GUIDE_ELIGIBILITY.REJECTED,
        reason: ACTION_GUIDE_REASONS.NOT_EXPLICITLY_APPROVED,
        candidateAssetId: candidate.assetId,
        reference: null,
      };
    }
    return {
      status: ACTION_GUIDE_ELIGIBILITY.ELIGIBLE,
      reason: ACTION_GUIDE_REASONS.EXPLICITLY_APPROVED,
      candidateAssetId: candidate.assetId,
      reference: { ...candidate, role: "ACTION_GUIDANCE_ONLY" },
    };
  }

  function prioritizeReferences(referencePackage, requestedLimit) {
    const limit = Number.isInteger(requestedLimit) && requestedLimit > 0 ? requestedLimit : DEFAULT_MAX_REFERENCE_IMAGES;
    const ordered = [referencePackage.identity[0], referencePackage.actionGuide[0]].filter(Boolean);
    const seen = new Set();
    return ordered.filter((entry) => !seen.has(entry.assetId) && seen.add(entry.assetId)).slice(0, limit);
  }

  function resolve(renderRequest = {}, resolveOptions = {}) {
    const primary = resolvePrimaryIdentity();
    const actionSemantic = extractActionSemantic(renderRequest);
    const expressionSemantic = extractExpressionSemantic(renderRequest);
    const actionCandidate = resolveAction(renderRequest);
    const actionGuideEligibility = classifyActionGuide(actionSemantic, actionCandidate);
    const referencePackage = {
      packageVersion: "yimma_canonical_identity_sheet_reference_package_v1",
      implementationVersion: YIMMA_IDENTITY_FIDELITY_IMPLEMENTATION_VERSION,
      identityArchitecture: YIMMA_IDENTITY_ARCHITECTURE,
      providerRoleEnforcement: PROVIDER_ROLE_ENFORCEMENT,
      identity: [primary],
      identitySheet: {
        assetId: primary.assetId,
        sha256: primary.sha256,
        sourceManifest: primary.sourceManifest,
        sourceAssetIds: [...primary.sourceAssetIds],
        sourceAssetSha256s: [...primary.sourceAssetSha256s],
      },
      action: actionGuideEligibility.reference ? [actionGuideEligibility.reference] : [],
      actionGuide: actionGuideEligibility.reference ? [actionGuideEligibility.reference] : [],
      actionCandidate,
      actionGuideEligibility: {
        status: actionGuideEligibility.status,
        reason: actionGuideEligibility.reason,
        candidateAssetId: actionGuideEligibility.candidateAssetId,
      },
      expression: [],
      expressionMode: "text_only",
      requestedSemantics: { action: actionSemantic, expression: expressionSemantic },
      priorityPolicy: [...REFERENCE_PRIORITY_POLICY],
    };
    const selectedReferences = prioritizeReferences(referencePackage, resolveOptions.maxReferenceImages ?? options.maxReferenceImages);
    return {
      ...referencePackage, selectedReferences,
      primaryReferencePath: primary.relativePath,
      primaryReferenceAbsolutePath: primary.absolutePath,
      primaryReferenceId: primary.assetId,
      referenceImageType: "yimma_studio_reference_package",
      identitySheetRelativePath: primary.relativePath,
      identitySheetAbsolutePath: primary.absolutePath,
      identitySheetExists: true,
      canonicalFrontRelativePath: primary.relativePath,
      canonicalFrontAbsolutePath: primary.absolutePath,
      canonicalFrontExists: true,
    };
  }

  return {
    resolve, resolvePrimaryIdentity, resolveIdentityEvidence, resolveAction, resolveExpression,
    classifyActionGuide, prioritizeReferences,
  };
}

function resolveYimmaMascotReferencePackage(renderRequest = {}, options = {}) {
  return createYimmaMascotReferencePackageResolver(options).resolve(renderRequest, options);
}

module.exports = {
  PRIMARY_CANONICAL_ASSET_ID, DEFAULT_MAX_REFERENCE_IMAGES, IDENTITY_ROLE_ORDER,
  YIMMA_IDENTITY_FIDELITY_IMPLEMENTATION_VERSION, YIMMA_IDENTITY_ARCHITECTURE,
  CANONICAL_IDENTITY_SHEET_ROLE, PROVIDER_ROLE_ENFORCEMENT,
  ACTION_GUIDE_ELIGIBILITY, ACTION_GUIDE_REASONS, DEFAULT_IDENTITY_SAFE_ACTION_GUIDE_POLICY,
  REFERENCE_PRIORITY_POLICY, extractActionSemantic, extractExpressionSemantic,
  createYimmaMascotReferencePackageResolver, resolveYimmaMascotReferencePackage,
};
