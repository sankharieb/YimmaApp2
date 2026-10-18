"use strict";

const LEARNER_VISUAL_IDENTITY_CONTRACT_VERSION = "learner_visual_identity_contract_v1";
const LEARNER_CONTINUITY_IMPLEMENTATION_VERSION = "phase_2_10_learner_continuity_v1";
const DEFAULT_LEARNER_PACK_ID = "generic_stylized_child_v1";
const DEFAULT_CANONICAL_LEARNER_ASSET_ID = "learner_generic_stylized_child_v1";
const DEFAULT_CANONICAL_LEARNER_SHA256 = "5a03a5666a333499ff9adb8d99ea0733356e3d824526030a7276bff62baa55cc";
const DEFAULT_LEARNER_CONTINUITY_ID = "learner_continuity_generic_stylized_child_v1";
const DEFAULT_APPEARANCE_FINGERPRINT = "generic_stylized_child_v1_identity";
const DEFAULT_CLOTHING_CONTINUITY_ID = "generic_stylized_child_v1_clothing";

function clone(value) {
  return JSON.parse(JSON.stringify(value));
}

function requireString(value, label) {
  if (typeof value !== "string" || value.trim().length === 0) {
    throw new Error(`${label} must be a non-empty string`);
  }
  return value.trim();
}

function describeLearnerVisualIdentityShape(value, boundary = "learner-identity-contract") {
  const isNull = value === null;
  const isArray = Array.isArray(value);
  const valueType = typeof value;
  let constructorName = null;
  let prototypeCategory = null;
  if (!isNull && valueType === "object") {
    constructorName = value.constructor?.name || null;
    const prototype = Object.getPrototypeOf(value);
    prototypeCategory = prototype === null
      ? "null-prototype"
      : prototype === Object.prototype
        ? "object-prototype"
        : "custom-prototype";
  }
  return {
    boundary,
    valueType,
    isArray,
    isNull,
    constructorName,
    prototypeCategory,
    contractVersionPresent: Boolean(
      !isNull && valueType === "object" && !isArray && value.contractVersion
    ),
  };
}

function buildDefaultLearnerVisualIdentityContract(childId) {
  return {
    contractVersion: LEARNER_VISUAL_IDENTITY_CONTRACT_VERSION,
    implementationVersion: LEARNER_CONTINUITY_IMPLEMENTATION_VERSION,
    childId: requireString(childId, "learnerVisualIdentity.childId"),
    learnerPackId: DEFAULT_LEARNER_PACK_ID,
    canonicalLearnerAssetId: DEFAULT_CANONICAL_LEARNER_ASSET_ID,
    canonicalLearnerSha256: DEFAULT_CANONICAL_LEARNER_SHA256,
    learnerContinuityId: DEFAULT_LEARNER_CONTINUITY_ID,
    appearanceFingerprint: DEFAULT_APPEARANCE_FINGERPRINT,
    clothingContinuityId: DEFAULT_CLOTHING_CONTINUITY_ID,
    source: {
      type: "APPROVED_STUDIO_SYNTHETIC_DEFAULT",
      provenanceType: "STUDIO_ORIGINAL_SYNTHETIC",
      privacyClassification: "SYNTHETIC_NON_PERSONAL",
      representsRealPerson: false,
      containsBiometricIdentity: false,
    },
    caregiverSelectedVisualAttributes: null,
  };
}

function validateLearnerVisualIdentityContract(
  contract,
  expectedChildId = null,
  boundary = "learner-identity-contract"
) {
  if (!contract || typeof contract !== "object" || Array.isArray(contract)) {
    const error = new Error("learnerVisualIdentity must be a plain object");
    error.code = "LEARNER_VISUAL_IDENTITY_INVALID_SHAPE";
    error.details = describeLearnerVisualIdentityShape(contract, boundary);
    throw error;
  }
  if (contract.contractVersion !== LEARNER_VISUAL_IDENTITY_CONTRACT_VERSION) {
    throw new Error(`learnerVisualIdentity.contractVersion must be ${LEARNER_VISUAL_IDENTITY_CONTRACT_VERSION}`);
  }
  if (contract.implementationVersion !== LEARNER_CONTINUITY_IMPLEMENTATION_VERSION) {
    throw new Error(`learnerVisualIdentity.implementationVersion must be ${LEARNER_CONTINUITY_IMPLEMENTATION_VERSION}`);
  }
  const normalized = clone(contract);
  normalized.childId = requireString(normalized.childId, "learnerVisualIdentity.childId");
  if (expectedChildId != null && normalized.childId !== requireString(expectedChildId, "mission.childId")) {
    throw new Error(
      `learnerVisualIdentity.childId must match mission.childId: ${normalized.childId} !== ${expectedChildId}`
    );
  }
  for (const field of [
    "learnerPackId",
    "canonicalLearnerAssetId",
    "canonicalLearnerSha256",
    "learnerContinuityId",
    "appearanceFingerprint",
    "clothingContinuityId",
  ]) {
    normalized[field] = requireString(normalized[field], `learnerVisualIdentity.${field}`);
  }
  if (!/^[a-f0-9]{64}$/.test(normalized.canonicalLearnerSha256)) {
    throw new Error("learnerVisualIdentity.canonicalLearnerSha256 must be a SHA-256 hex digest");
  }
  if (!normalized.source || typeof normalized.source !== "object" || Array.isArray(normalized.source)) {
    throw new Error("learnerVisualIdentity.source must be a plain object");
  }
  requireString(normalized.source.type, "learnerVisualIdentity.source.type");
  requireString(normalized.source.provenanceType, "learnerVisualIdentity.source.provenanceType");
  requireString(normalized.source.privacyClassification, "learnerVisualIdentity.source.privacyClassification");
  if (normalized.source.representsRealPerson !== false || normalized.source.containsBiometricIdentity !== false) {
    throw new Error("learnerVisualIdentity v1 must remain synthetic and non-personal");
  }
  if (normalized.caregiverSelectedVisualAttributes != null) {
    if (
      typeof normalized.caregiverSelectedVisualAttributes !== "object" ||
      Array.isArray(normalized.caregiverSelectedVisualAttributes)
    ) {
      throw new Error("learnerVisualIdentity.caregiverSelectedVisualAttributes must be null or a plain object");
    }
  }
  return normalized;
}

function resolveLearnerVisualIdentityContract(input = {}) {
  const childId = requireString(input.childId, "learnerVisualIdentity.childId");
  if (input.learnerVisualIdentity == null) {
    return buildDefaultLearnerVisualIdentityContract(childId);
  }
  return validateLearnerVisualIdentityContract(
    input.learnerVisualIdentity,
    childId,
    input.boundary || "learner-identity-contract"
  );
}

module.exports = {
  LEARNER_VISUAL_IDENTITY_CONTRACT_VERSION,
  LEARNER_CONTINUITY_IMPLEMENTATION_VERSION,
  DEFAULT_LEARNER_PACK_ID,
  DEFAULT_CANONICAL_LEARNER_ASSET_ID,
  DEFAULT_CANONICAL_LEARNER_SHA256,
  DEFAULT_LEARNER_CONTINUITY_ID,
  DEFAULT_APPEARANCE_FINGERPRINT,
  DEFAULT_CLOTHING_CONTINUITY_ID,
  describeLearnerVisualIdentityShape,
  buildDefaultLearnerVisualIdentityContract,
  validateLearnerVisualIdentityContract,
  resolveLearnerVisualIdentityContract,
};
