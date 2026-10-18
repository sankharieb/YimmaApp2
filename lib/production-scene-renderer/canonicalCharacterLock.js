"use strict";

const CHARACTER_LOCK_VERSION = "1.0.0";
const PROTECTED_TRAIT_SET_VERSION = "yimma_protected_traits_v1";

const YIMMA_PROTECTED_TRAITS = Object.freeze([
  "faceGeometry", "eyeGeometry", "eyePlacement", "pupilIrisTreatment", "mouthShapeLanguage",
  "gillCount", "gillPlacement", "gillShape", "appendageArrangement", "headShape", "torsoShape",
  "limbProportions", "bodySilhouette", "bodyColor", "bellyColor", "surfaceMaterialAppearance",
  "canonicalFacialProportions",
]);

const YIMMA_FORBIDDEN_IDENTITY_CHANGES = Object.freeze([
  "generic axolotl substitution", "head reshaping", "eye redesign", "gill redesign",
  "gill count changes", "body proportion changes", "limb proportion changes", "color drift",
  "clothing", "accessories", "species reinterpretation", "excessive anthropomorphic redesign",
]);

function minimalReference(reference, role) {
  return {
    assetId: reference.assetId,
    contentSha256: reference.sha256,
    semanticName: reference.semanticName,
    role,
  };
}

function buildCanonicalCharacterLock(request, referencePackage, options = {}) {
  const canonical = referencePackage.yimma.canonicalReferences[0];
  const pose = referencePackage.yimma.pose;
  if (!canonical || canonical.category !== "canonical") {
    const error = new Error("Canonical Yimma identity reference is required.");
    error.code = "CANONICAL_YIMMA_IDENTITY_REFERENCE_REQUIRED";
    throw error;
  }
  if (!pose || pose.category !== "pose") {
    const error = new Error("Yimma pose guidance reference is required.");
    error.code = "YIMMA_POSE_GUIDANCE_REFERENCE_REQUIRED";
    throw error;
  }
  return {
    contractName: "CanonicalCharacterLock",
    schemaVersion: "1.0.0",
    characterLockVersion: CHARACTER_LOCK_VERSION,
    protectedTraitSetVersion: PROTECTED_TRAIT_SET_VERSION,
    characterId: "yimma",
    canonicalIdentityAssetId: canonical.assetId,
    canonicalIdentityReference: minimalReference(canonical, "YIMMA_CANONICAL_IDENTITY"),
    identityAuthority: "PRIMARY",
    identityLockRequired: true,
    poseGuidanceReference: minimalReference(pose, "YIMMA_POSE_GUIDANCE"),
    poseAuthority: "POSE_GUIDANCE_ONLY",
    protectedTraits: [...YIMMA_PROTECTED_TRAITS],
    forbiddenIdentityChanges: [...YIMMA_FORBIDDEN_IDENTITY_CHANGES],
    authorityRules: [
      "canonical identity controls every protected identity trait",
      "pose guidance controls posture only",
      "learner, object, and environment references have no authority over Yimma identity",
      "scene interpretation may not redefine Yimma identity",
    ],
    continuityMetadata: {
      canonicalIdentityFingerprint: canonical.sha256,
      characterLockVersion: CHARACTER_LOCK_VERSION,
      protectedTraitSetVersion: PROTECTED_TRAIT_SET_VERSION,
      referenceAssetId: canonical.assetId,
      referenceSha256: canonical.sha256,
      identityAuthority: "PRIMARY",
      previousApprovedYimmaFrameReference: options.previousApprovedYimmaFrameReference || request.continuity.previousScene?.approvedFrameReference || null,
      continuityConfidenceState: "NOT_EVALUATED",
      humanIdentityApprovalState: "REVIEW_REQUIRED",
    },
  };
}

module.exports = {
  CHARACTER_LOCK_VERSION,
  PROTECTED_TRAIT_SET_VERSION,
  YIMMA_PROTECTED_TRAITS,
  YIMMA_FORBIDDEN_IDENTITY_CHANGES,
  buildCanonicalCharacterLock,
};
