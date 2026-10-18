"use strict";

const crypto = require("crypto");

function assertPlainObject(value, label) {
  if (!value || typeof value !== "object" || Array.isArray(value)) {
    throw new Error(`${label}_MUST_BE_OBJECT`);
  }
}

function toStableValue(value) {
  if (Array.isArray(value)) {
    return value.map((entry) => toStableValue(entry));
  }
  if (value && typeof value === "object") {
    return Object.keys(value)
      .sort()
      .reduce((result, key) => {
        const entry = value[key];
        if (typeof entry === "undefined") {
          return result;
        }
        result[key] = toStableValue(entry);
        return result;
      }, {});
  }
  return value;
}

function createStableJson(value) {
  return JSON.stringify(toStableValue(value));
}

function createSha256(value) {
  return crypto.createHash("sha256").update(String(value), "utf8").digest("hex");
}

function buildDeterministicHash(value) {
  return createSha256(createStableJson(value));
}

function createSemanticSnapshot(conditioningPackage) {
  assertPlainObject(conditioningPackage, "CONDITIONING_PACKAGE");
  return {
    identityConditioning: conditioningPackage.identityConditioning,
    entityRegions: conditioningPackage.entityRegions,
    poseGuidance: conditioningPackage.poseGuidance,
    relationshipGraph: conditioningPackage.relationshipGraph,
    contactMap: conditioningPackage.contactMap,
    depthIntent: conditioningPackage.depthIntent,
    attentionMap: conditioningPackage.attentionMap,
    styleConstraints: conditioningPackage.styleConstraints,
    continuityConstraints: conditioningPackage.continuityConstraints,
    sensoryConstraints: conditioningPackage.sensoryConstraints,
    negativeConstraints: conditioningPackage.negativeConstraints,
    outputRequirements: conditioningPackage.outputRequirements,
    synthesisComplexity: conditioningPackage.synthesisComplexity,
    renderStrategy: conditioningPackage.renderStrategy,
    capabilityManifest: conditioningPackage.capabilityManifest,
  };
}

module.exports = {
  toStableValue,
  createStableJson,
  createSha256,
  buildDeterministicHash,
  createSemanticSnapshot,
};
