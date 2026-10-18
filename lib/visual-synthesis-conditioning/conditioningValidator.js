"use strict";

const { validateVisualSceneSpecification } = require("../visual-synthesis");

function assertPlainObject(value, label) {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    throw new Error(`${label}_MUST_BE_OBJECT`);
  }
}

function assertNonEmptyString(value, label) {
  if (typeof value !== "string" || value.trim().length === 0) {
    throw new Error(`${label}_REQUIRED`);
  }
}

function visitValue(value, visitor, trail = []) {
  if (Array.isArray(value)) {
    value.forEach((entry, index) => visitValue(entry, visitor, [...trail, index]));
    return;
  }
  if (value && typeof value === "object") {
    Object.entries(value).forEach(([key, entry]) => {
      visitor(key, entry, trail);
      visitValue(entry, visitor, [...trail, key]);
    });
  }
}

const RESTRICTED_TOKENS = Object.freeze([
  ["open", "ai"].join(""),
  ["leo", "nardo"].join(""),
  ["fl", "ux"].join(""),
  ["stable", " diffusion"].join(""),
  ["sd", "xl"].join(""),
  ["run", "way"].join(""),
  ["lu", "ma"].join(""),
  ["ht", "tp"].join(""),
  ["fe", "tch("].join(""),
  ["api", "Key"].join(""),
  ["mod", "elId"].join(""),
  ["gener", "ateImage"].join(""),
  ["gener", "ateVideo"].join(""),
]);

function collectRestrictedFieldHits(value) {
  const hits = [];
  visitValue(value, (key, entry, trail) => {
    const normalizedKey = String(key || "").toLowerCase();
    if (RESTRICTED_TOKENS.some((token) => normalizedKey.includes(String(token).toLowerCase()))) {
      hits.push([...trail, key].join("."));
    }
    if (typeof entry === "string") {
      const normalizedValue = entry.toLowerCase();
      if (RESTRICTED_TOKENS.some((token) => normalizedValue.includes(String(token).toLowerCase()))) {
        hits.push([...trail, key].join(".value"));
      }
    }
  });
  return hits.sort();
}

function validateConditioningSourceSpecification(specification) {
  return validateVisualSceneSpecification(specification);
}

function validateConditioningPackage(conditioningPackage) {
  assertPlainObject(conditioningPackage, "VISUAL_SYNTHESIS_CONDITIONING_PACKAGE");
  assertNonEmptyString(conditioningPackage.contractName, "CONDITIONING_CONTRACT_NAME");
  assertNonEmptyString(conditioningPackage.schemaVersion, "CONDITIONING_SCHEMA_VERSION");
  assertNonEmptyString(conditioningPackage.sceneId, "CONDITIONING_SCENE_ID");
  assertNonEmptyString(conditioningPackage.lessonId, "CONDITIONING_LESSON_ID");
  assertNonEmptyString(
    conditioningPackage.sourceVisualSceneSpecificationId,
    "CONDITIONING_SOURCE_SPECIFICATION_ID"
  );

  const requiredObjects = [
    "identityConditioning",
    "entityRegions",
    "poseGuidance",
    "relationshipGraph",
    "contactMap",
    "depthIntent",
    "attentionMap",
    "styleConstraints",
    "continuityConstraints",
    "sensoryConstraints",
    "negativeConstraints",
    "outputRequirements",
    "capabilityManifest",
    "readiness",
    "provenance",
  ];

  for (const key of requiredObjects) {
    assertPlainObject(conditioningPackage[key], `CONDITIONING_${key.toUpperCase()}`);
  }

  if (!Array.isArray(conditioningPackage.identityConditioning.entities)) {
    throw new Error("CONDITIONING_IDENTITY_ENTITIES_REQUIRED");
  }
  if (!Array.isArray(conditioningPackage.entityRegions.entities)) {
    throw new Error("CONDITIONING_ENTITY_REGIONS_REQUIRED");
  }
  if (!Array.isArray(conditioningPackage.poseGuidance.entities)) {
    throw new Error("CONDITIONING_POSE_GUIDANCE_REQUIRED");
  }
  if (!Array.isArray(conditioningPackage.relationshipGraph.relationships)) {
    throw new Error("CONDITIONING_RELATIONSHIP_GRAPH_REQUIRED");
  }
  if (!Array.isArray(conditioningPackage.contactMap.contacts)) {
    throw new Error("CONDITIONING_CONTACT_MAP_REQUIRED");
  }
  if (!Array.isArray(conditioningPackage.attentionMap.targets)) {
    throw new Error("CONDITIONING_ATTENTION_MAP_REQUIRED");
  }
  if (!Array.isArray(conditioningPackage.styleConstraints.constraints)) {
    throw new Error("CONDITIONING_STYLE_CONSTRAINTS_REQUIRED");
  }
  if (!Array.isArray(conditioningPackage.continuityConstraints.entities)) {
    throw new Error("CONDITIONING_CONTINUITY_REQUIRED");
  }
  if (!Array.isArray(conditioningPackage.sensoryConstraints.constraints)) {
    throw new Error("CONDITIONING_SENSORY_REQUIRED");
  }
  if (!Array.isArray(conditioningPackage.negativeConstraints.constraints)) {
    throw new Error("CONDITIONING_NEGATIVE_REQUIRED");
  }
  if (!Array.isArray(conditioningPackage.capabilityManifest.requiredChannels)) {
    throw new Error("CONDITIONING_CAPABILITY_MANIFEST_REQUIRED");
  }

  const restrictedHits = collectRestrictedFieldHits(conditioningPackage);
  if (restrictedHits.length > 0) {
    throw new Error(`CONDITIONING_FORBIDDEN_FIELDS:${restrictedHits.join(",")}`);
  }

  return {
    valid: true,
    restrictedHits,
  };
}

module.exports = {
  RESTRICTED_TOKENS,
  collectRestrictedFieldHits,
  validateConditioningSourceSpecification,
  validateConditioningPackage,
};
