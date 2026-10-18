"use strict";

const crypto = require("crypto");

const CHANNELS = Object.freeze(["ENTITY_REGION", "POSE", "DEPTH", "ATTENTION", "CONTACT_MAP"]);
const CONTROL_STATUS = Object.freeze({
  DIRECT: "DIRECT",
  ADAPTED: "ADAPTED",
  TRANSLATION_READY_BUT_NOT_EXECUTED: "TRANSLATION_READY_BUT_NOT_EXECUTED",
  UNSUPPORTED: "UNSUPPORTED",
  MEMORY_BLOCKED: "MEMORY_BLOCKED",
  OUT_OF_SCOPE: "OUT_OF_SCOPE_6_4I",
});

function stable(value) {
  if (Array.isArray(value)) return value.map(stable);
  if (value && typeof value === "object") {
    return Object.fromEntries(Object.keys(value).sort().map((key) => [key, stable(value[key])]));
  }
  return value;
}

function hash(value) {
  return crypto.createHash("sha256").update(JSON.stringify(stable(value))).digest("hex");
}

function assertBounds(bounds) {
  if (!Array.isArray(bounds) || bounds.length !== 4 || bounds.some((value) => !Number.isFinite(value))) {
    throw new Error("ENTITY_REGION_BOUNDS_INVALID");
  }
}

function translateEntityRegions(regions, width, height) {
  const entries = [...(regions || [])]
    .map((entry) => {
      assertBounds(entry.bounds);
      return { entityId: entry.entityId, role: entry.role || "support", bounds: [...entry.bounds] };
    })
    .sort((left, right) => left.entityId.localeCompare(right.entityId));
  const artifact = { representation: "normalized_region_map", width, height, entries };
  return { ...artifact, deterministicHash: hash(artifact) };
}

function translatePose(pose, width, height) {
  const keypoints = [...(pose?.keypoints || [])].map((point) => {
    if (!Array.isArray(point) || point.length !== 2 || point.some((value) => !Number.isFinite(value))) {
      throw new Error("POSE_KEYPOINT_INVALID");
    }
    return [point[0], point[1]];
  });
  const artifact = { representation: "synthetic_keypoint_map", width, height, entityId: pose?.entityId || null, keypoints };
  return { ...artifact, deterministicHash: hash(artifact) };
}

function translateDepth(layers, width, height) {
  const entries = [...(layers || [])]
    .map((entry) => ({ entityId: entry.entityId, layer: Number(entry.layer) }))
    .sort((left, right) => left.layer - right.layer || left.entityId.localeCompare(right.entityId));
  const artifact = { representation: "ordinal_depth_map", width, height, entries };
  return { ...artifact, deterministicHash: hash(artifact) };
}

function translateAttention(weights, width, height) {
  const entries = [...(weights || [])]
    .map((entry) => ({ entityId: entry.entityId, weight: Number(entry.weight) }))
    .sort((left, right) => left.entityId.localeCompare(right.entityId));
  if (entries.some((entry) => !Number.isFinite(entry.weight) || entry.weight < 0 || entry.weight > 1)) {
    throw new Error("ATTENTION_WEIGHT_INVALID");
  }
  const artifact = { representation: "spatial_weight_map", width, height, entries };
  return { ...artifact, deterministicHash: hash(artifact) };
}

function translateEffectiveContacts(effectiveContacts, width, height) {
  const entries = [...(effectiveContacts || [])]
    .map((entry) => ({
      effectiveContactId: entry.effectiveContactId,
      relationshipType: entry.relationshipType,
      source: { entityId: entry.sourceEntityId, region: entry.sourceRegion },
      target: { entityId: entry.targetEntityId, region: entry.targetRegion },
      required: entry.required === true,
      visibilityPriority: entry.visibilityPriority,
      provenance: (entry.contributors || []).map((contributor) => contributor.contactId).sort(),
    }))
    .sort((left, right) => left.effectiveContactId.localeCompare(right.effectiveContactId));
  const artifact = { representation: "canonical_contact_edge_map", width, height, entries };
  return { ...artifact, deterministicHash: hash(artifact) };
}

function translateControlPackage(input, adapter) {
  const width = input.width || 256;
  const height = input.height || 256;
  const entityRegionControl = translateEntityRegions(input.entityRegions, width, height);
  const poseControl = translatePose(input.pose, width, height);
  const depthControl = translateDepth(input.depth, width, height);
  const attentionControl = translateAttention(input.attention, width, height);
  const contactControl = translateEffectiveContacts(input.effectiveContacts, width, height);
  const translatedChannels = [...CHANNELS];
  const packageValue = {
    contractName: "ControlTranslationPackage",
    schemaVersion: "1.0.0",
    sourceConditioningPackageId: input.sourceConditioningPackageId || input.id,
    adapterId: adapter.adapterId,
    adapterVersion: adapter.adapterVersion,
    entityRegionControl,
    poseControl,
    depthControl,
    attentionControl,
    contactControl,
    supportedChannels: adapter.supportedChannels,
    translatedChannels,
    deferredChannels: adapter.deferredChannels || [],
    unsupportedChannels: adapter.unsupportedChannels || [],
    identityStatus: CONTROL_STATUS.OUT_OF_SCOPE,
  };
  return { ...packageValue, deterministicHash: hash(packageValue) };
}

module.exports = {
  CHANNELS,
  CONTROL_STATUS,
  hash,
  translateEntityRegions,
  translatePose,
  translateDepth,
  translateAttention,
  translateEffectiveContacts,
  translateControlPackage,
};
