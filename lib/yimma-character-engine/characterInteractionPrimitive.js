"use strict";

const SCHEMA_VERSION = "1.0.0";
const CHARACTER_TYPES = Object.freeze(["LEARNER", "YIMMA", "CHARACTER"]);
const COMPOSITION_REQUIREMENTS = Object.freeze(["CHARACTER_ONLY"]);
const PRODUCTION_STATUSES = Object.freeze(["READY", "BLOCKED_PRIMITIVE_NOT_AVAILABLE"]);

function validateCharacterInteractionPrimitive(value) {
  const errors = [];
  if (value?.contractName !== "CharacterInteractionPrimitive") errors.push("INTERACTION_PRIMITIVE_CONTRACT_INVALID");
  if (value?.schemaVersion !== SCHEMA_VERSION) errors.push("INTERACTION_PRIMITIVE_SCHEMA_INVALID");
  if (typeof value?.primitiveId !== "string" || !value.primitiveId) errors.push("INTERACTION_PRIMITIVE_ID_REQUIRED");
  if (!CHARACTER_TYPES.includes(value?.characterType)) errors.push("INTERACTION_PRIMITIVE_CHARACTER_TYPE_INVALID");
  if (typeof value?.semanticIntent !== "string" || !value.semanticIntent) errors.push("INTERACTION_PRIMITIVE_SEMANTIC_INTENT_REQUIRED");
  if (!Array.isArray(value?.supportedIntents) || !value.supportedIntents.includes(value.semanticIntent)) errors.push("INTERACTION_PRIMITIVE_SUPPORTED_INTENTS_INVALID");
  if (!Array.isArray(value?.supportedBodyState) || value.supportedBodyState.length === 0) errors.push("INTERACTION_PRIMITIVE_BODY_STATE_REQUIRED");
  if (!Array.isArray(value?.availableHands)) errors.push("INTERACTION_PRIMITIVE_HAND_STATE_REQUIRED");
  if (!Array.isArray(value?.supportedTargetRegions) || value.supportedTargetRegions.length === 0) errors.push("INTERACTION_PRIMITIVE_TARGET_REGION_REQUIRED");
  if (typeof value?.externalObjectCompatible !== "boolean") errors.push("INTERACTION_PRIMITIVE_OBJECT_COMPATIBILITY_REQUIRED");
  for (const capability of ["supportsExternalGrip", "interactionLayeringSupported", "gripChannelAvailable"]) {
    if (value?.[capability] !== undefined && typeof value[capability] !== "boolean") errors.push("INTERACTION_PRIMITIVE_GRIP_CAPABILITY_INVALID");
  }
  if (value?.supportedRelationships !== undefined && !Array.isArray(value.supportedRelationships)) errors.push("INTERACTION_PRIMITIVE_RELATIONSHIPS_INVALID");
  if (!COMPOSITION_REQUIREMENTS.includes(value?.compositionRequirement)) errors.push("INTERACTION_PRIMITIVE_COMPOSITION_REQUIREMENT_INVALID");
  if (!Array.isArray(value?.assetCandidates)) errors.push("INTERACTION_PRIMITIVE_ASSET_CANDIDATES_REQUIRED");
  if (!PRODUCTION_STATUSES.includes(value?.productionStatus)) errors.push("INTERACTION_PRIMITIVE_PRODUCTION_STATUS_INVALID");
  if (!Number.isInteger(value?.version) || value.version < 1) errors.push("INTERACTION_PRIMITIVE_VERSION_INVALID");
  for (const candidate of value?.assetCandidates || []) {
    if (typeof candidate.assetId !== "string" || !candidate.assetId) errors.push("INTERACTION_PRIMITIVE_CANDIDATE_ASSET_ID_REQUIRED");
    if (!Number.isInteger(candidate.priority) || candidate.priority < 0) errors.push("INTERACTION_PRIMITIVE_CANDIDATE_PRIORITY_INVALID");
    if (typeof candidate.interactionCompatible !== "boolean") errors.push("INTERACTION_PRIMITIVE_CANDIDATE_COMPATIBILITY_REQUIRED");
    if (!Array.isArray(candidate.rejectionCodes)) errors.push("INTERACTION_PRIMITIVE_CANDIDATE_REJECTIONS_REQUIRED");
  }
  return { valid: errors.length === 0, errors: [...new Set(errors)] };
}

function validateCharacterInteractionPrimitiveCatalog(catalog) {
  const errors = [];
  if (catalog?.contractName !== "CharacterInteractionPrimitiveCatalog") errors.push("INTERACTION_PRIMITIVE_CATALOG_INVALID");
  if (catalog?.schemaVersion !== SCHEMA_VERSION) errors.push("INTERACTION_PRIMITIVE_CATALOG_SCHEMA_INVALID");
  if (!Array.isArray(catalog?.primitives)) errors.push("INTERACTION_PRIMITIVE_CATALOG_ENTRIES_REQUIRED");
  const ids = new Set();
  for (const primitive of catalog?.primitives || []) {
    errors.push(...validateCharacterInteractionPrimitive(primitive).errors);
    if (ids.has(primitive.primitiveId)) errors.push("INTERACTION_PRIMITIVE_ID_DUPLICATE");
    ids.add(primitive.primitiveId);
  }
  return { valid: errors.length === 0, errors: [...new Set(errors)] };
}

module.exports = { CHARACTER_INTERACTION_PRIMITIVE_SCHEMA_VERSION: SCHEMA_VERSION, CHARACTER_TYPES, COMPOSITION_REQUIREMENTS, PRODUCTION_STATUSES, validateCharacterInteractionPrimitive, validateCharacterInteractionPrimitiveCatalog };
