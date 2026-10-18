"use strict";

const LEARNER_ASSET_CATEGORIES = Object.freeze(["learner", "learner_pose", "learner_expression"]);
const LEARNER_CANONICAL_SEMANTIC = "generic_stylized_child";
const LEARNER_POSE_SEMANTICS = Object.freeze(["brush_hair_start", "brush_hair_downward", "right_hand_near_head", "right_hand_grip_ready_near_head"]);
const SAFE_LEARNER_PROVENANCE_TYPES = Object.freeze(["STUDIO_ORIGINAL_SYNTHETIC", "COMMISSIONED_ORIGINAL_SYNTHETIC"]);
const SAFE_LEARNER_PRIVACY_CLASSIFICATION = "SYNTHETIC_NON_PERSONAL";

function validateLearnerAssetSafety(asset) {
  const errors = [];
  if (!asset || !LEARNER_ASSET_CATEGORIES.includes(asset.category)) {
    errors.push({ code: "LEARNER_CATEGORY_INVALID", message: "Learner assets must use a dedicated learner category." });
    return { valid: false, errors };
  }
  if (asset.category === "learner" && asset.semanticName !== LEARNER_CANONICAL_SEMANTIC) {
    errors.push({ code: "LEARNER_CANONICAL_SEMANTIC_INVALID", message: "Canonical learner identity must use generic_stylized_child." });
  }
  if (asset.category === "learner_pose" && !LEARNER_POSE_SEMANTICS.includes(asset.semanticName)) {
    errors.push({ code: "LEARNER_POSE_SEMANTIC_INVALID", message: "Learner pose semantic is not registered in the V1 pack." });
  }
  if (asset.learnerPackId !== "generic_stylized_child_v1") {
    errors.push({ code: "LEARNER_IDENTITY_PACK_REQUIRED", message: "Learner asset must belong to the stable generic_stylized_child_v1 identity pack." });
  }
  if (!SAFE_LEARNER_PROVENANCE_TYPES.includes(asset.provenanceType)) {
    errors.push({ code: "LEARNER_PROVENANCE_NOT_APPROVED", message: "Learner provenance must be verified synthetic original artwork." });
  }
  if (asset.privacyClassification !== SAFE_LEARNER_PRIVACY_CLASSIFICATION) {
    errors.push({ code: "LEARNER_PRIVATE_PHOTO_PROVENANCE_REJECTED", message: "Real-child, private-photo, biometric, or unverified provenance is forbidden." });
  }
  if (asset.representsRealPerson === true || asset.containsBiometricIdentity === true || asset.privateSource === true) {
    errors.push({ code: "LEARNER_PRIVATE_PHOTO_PROVENANCE_REJECTED", message: "Learner references cannot represent or derive from a private real child." });
  }
  if (asset.identityLockCompatible !== true) {
    errors.push({ code: "LEARNER_CONTINUITY_LOCK_REQUIRED", message: "Learner asset must be compatible with the stable V1 visual identity lock." });
  }
  return { valid: errors.length === 0, errors };
}

function isLearnerAssetProductionEligible(asset) {
  return Boolean(
    validateLearnerAssetSafety(asset).valid &&
    asset.fileExists === true &&
    asset.editoriallyApproved === true &&
    asset.technicallyUsable === true &&
    asset.productionEligible === true
  );
}

function validateLearnerReferencePack(pack) {
  const errors = [];
  if (pack?.contractName !== "GenericLearnerReferencePack") errors.push({ code: "INVALID_CONTRACT_NAME" });
  if (pack?.learnerPackId !== "generic_stylized_child_v1") errors.push({ code: "INVALID_LEARNER_PACK_ID" });
  if (pack?.representationStyle !== "GENERIC_STYLIZED_CHILD") errors.push({ code: "INVALID_REPRESENTATION_STYLE" });
  if (pack?.representsRealPerson !== false) errors.push({ code: "REAL_PERSON_REPRESENTATION_FORBIDDEN" });
  if (!pack?.visualLock || !Array.isArray(pack.visualLock.lockedTraits)) errors.push({ code: "VISUAL_LOCK_REQUIRED" });
  if (!Array.isArray(pack?.referenceSlots)) errors.push({ code: "REFERENCE_SLOTS_REQUIRED" });
  return { valid: errors.length === 0, errors };
}

module.exports = {
  LEARNER_ASSET_CATEGORIES,
  LEARNER_CANONICAL_SEMANTIC,
  LEARNER_POSE_SEMANTICS,
  SAFE_LEARNER_PROVENANCE_TYPES,
  SAFE_LEARNER_PRIVACY_CLASSIFICATION,
  validateLearnerAssetSafety,
  isLearnerAssetProductionEligible,
  validateLearnerReferencePack,
};
