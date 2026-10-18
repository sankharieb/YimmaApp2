"use strict";

const crypto = require("crypto");
const fs = require("fs");
const path = require("path");
const { createStudioAssetRegistry } = require("../../yimma-studio/asset-registry");
const {
  validateLearnerVisualIdentityContract,
} = require("../../learner-identity/learnerVisualIdentityContract");

const LEARNER_CANONICAL_REFERENCE_ROLE = "LEARNER_CANONICAL_IDENTITY";

function sha256File(filePath) {
  return crypto.createHash("sha256").update(fs.readFileSync(filePath)).digest("hex");
}

function isWithinProject(projectRoot, candidate) {
  const relative = path.relative(projectRoot, candidate);
  return relative !== "" && !relative.startsWith("..") && !path.isAbsolute(relative);
}

function createLearnerCanonicalReferenceResolver(options = {}) {
  const projectRoot = path.resolve(options.projectRoot || process.cwd());
  const assetRegistry = options.assetRegistry || createStudioAssetRegistry({ projectRoot });

  function resolve(renderRequest) {
    const identity = validateLearnerVisualIdentityContract(
      renderRequest?.learnerVisualIdentity,
      renderRequest?.childId
    );
    const asset = assetRegistry.getAssetById(identity.canonicalLearnerAssetId);
    if (asset.category !== "learner" || asset.learnerPackId !== identity.learnerPackId) {
      const error = new Error(
        `[openaiAdapter] Learner canonical identity is invalid: ${asset.assetId}`
      );
      error.code = "OPENAI_LEARNER_REFERENCE_IDENTITY_INVALID";
      throw error;
    }
    if (
      asset.editoriallyApproved !== true ||
      asset.technicallyUsable !== true ||
      asset.productionEligible !== true ||
      asset.preferred !== true
    ) {
      const error = new Error(
        `[openaiAdapter] Learner canonical identity is not production eligible: ${asset.assetId}`
      );
      error.code = "OPENAI_LEARNER_REFERENCE_NOT_ELIGIBLE";
      throw error;
    }
    if (asset.sha256 !== identity.canonicalLearnerSha256) {
      const error = new Error(`[openaiAdapter] Learner canonical contract hash mismatch: ${asset.assetId}`);
      error.code = "OPENAI_LEARNER_REFERENCE_HASH_MISMATCH";
      throw error;
    }
    const absolutePath = path.resolve(projectRoot, asset.path);
    if (!isWithinProject(projectRoot, absolutePath) || !fs.existsSync(absolutePath)) {
      const error = new Error(`[openaiAdapter] Learner canonical reference is missing: ${asset.assetId}`);
      error.code = "OPENAI_LEARNER_REFERENCE_MISSING";
      throw error;
    }
    if (sha256File(absolutePath) !== asset.sha256) {
      const error = new Error(`[openaiAdapter] Learner canonical reference file hash mismatch: ${asset.assetId}`);
      error.code = "OPENAI_LEARNER_REFERENCE_FILE_HASH_MISMATCH";
      throw error;
    }
    return {
      id: asset.assetId,
      assetId: asset.assetId,
      category: asset.category,
      semanticName: asset.semanticName,
      role: LEARNER_CANONICAL_REFERENCE_ROLE,
      relativePath: asset.path,
      absolutePath,
      sha256: asset.sha256,
      learnerPackId: identity.learnerPackId,
      learnerContinuityId: identity.learnerContinuityId,
      appearanceFingerprint: identity.appearanceFingerprint,
      clothingContinuityId: identity.clothingContinuityId,
      identityAuthorityOnly: true,
    };
  }

  return { resolve };
}

module.exports = {
  LEARNER_CANONICAL_REFERENCE_ROLE,
  createLearnerCanonicalReferenceResolver,
};
