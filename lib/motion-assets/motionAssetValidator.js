"use strict";

const { sha256 } = require("../learning-episode-timeline/canonicalSerialization");
const { MOTION_ASSET_CONTRACT, SCHEMA_VERSION, PHASE_MARKER, APPROVAL_STATES, PACKAGE_KINDS, CAPABILITY_STATES, RESOLUTION_STATES, YIMMA_IDENTITY, HELPER_IDENTITY, HAIRBRUSH_AUTHORITY } = require("./constants");

const ERROR_CODES = Object.freeze({
  CONTRACT_INVALID: "MOTION_ASSET_SCHEMA_INVALID", IDENTITY_UNKNOWN: "MOTION_ASSET_IDENTITY_UNKNOWN", IDENTITY_SHA_MISMATCH: "MOTION_ASSET_IDENTITY_SHA_MISMATCH",
  DUPLICATE_LAYER: "MOTION_ASSET_DUPLICATE_LAYER", MISSING_LAYER: "MOTION_ASSET_MISSING_LAYER", LAYER_SHA_INVALID: "MOTION_ASSET_LAYER_SHA_INVALID",
  DRAW_ORDER_INVALID: "MOTION_ASSET_DRAW_ORDER_INVALID", COORDINATE_INVALID: "MOTION_ASSET_COORDINATE_INVALID", REQUIRED_PIVOT_UNRESOLVED: "MOTION_ASSET_REQUIRED_PIVOT_UNRESOLVED",
  JOINT_HIERARCHY_INVALID: "MOTION_ASSET_JOINT_HIERARCHY_INVALID", JOINT_CYCLE: "MOTION_ASSET_JOINT_CYCLE", SOCKET_MISSING: "MOTION_ASSET_SOCKET_MISSING",
  SOCKET_TARGET_INVALID: "MOTION_ASSET_SOCKET_TARGET_INVALID", CONTACT_POINT_MISSING: "MOTION_ASSET_CONTACT_POINT_MISSING", PROP_ANCHOR_MISSING: "MOTION_ASSET_PROP_ANCHOR_MISSING",
  ACTION_UNSUPPORTED: "MOTION_ASSET_ACTION_UNSUPPORTED", ACTION_REQUIREMENT_UNSATISFIED: "MOTION_ASSET_ACTION_REQUIREMENT_UNSATISFIED",
  CROSS_CHARACTER_CONTAMINATION: "MOTION_ASSET_CROSS_CHARACTER_CONTAMINATION", PRODUCTION_ELIGIBILITY_UNAUTHORIZED: "MOTION_ASSET_PRODUCTION_ELIGIBILITY_UNAUTHORIZED",
  PROVENANCE_MISSING: "MOTION_ASSET_PROVENANCE_MISSING", APPROVAL_INVALID: "MOTION_ASSET_APPROVAL_INVALID", SENSORY_INVALID: "MOTION_ASSET_SENSORY_INVALID",
  PROVIDER_CONTAMINATION: "MOTION_ASSET_PROVIDER_CONTAMINATION", INTEGRITY_MISMATCH: "MOTION_ASSET_INTEGRITY_MISMATCH",
});
const SHA_PATTERN = /^[a-f0-9]{64}$/;
const FORBIDDEN_KEYS = new Set(["provider", "providerid", "model", "modelid", "endpoint", "apikey", "reactnative", "reanimated", "expo", "windowsPath", "lottie", "rive", "spine"] .map((item) => item.toLowerCase()));
const AUTHORITIES = new Map([YIMMA_IDENTITY, HELPER_IDENTITY, HAIRBRUSH_AUTHORITY].map((item) => [item.assetId, item]));

function add(errors, code, path, message) { errors.push({ code, path, message }); }
function validPoint(point) { return point && [point.x, point.y].every((value) => typeof value === "number" && value >= 0 && value <= 1); }
function validBounds(bounds) { return bounds && [bounds.x, bounds.y, bounds.width, bounds.height].every((value) => typeof value === "number" && value >= 0 && value <= 1) && bounds.x + bounds.width <= 1 && bounds.y + bounds.height <= 1; }
function scanNeutrality(value, path, errors) {
  if (Array.isArray(value)) return value.forEach((item, index) => scanNeutrality(item, `${path}[${index}]`, errors));
  if (!value || typeof value !== "object") {
    if (typeof value === "string" && (/^[a-z]:\\/i.test(value) || value.toLowerCase().includes("openai") || value.includes("/v1/"))) add(errors, ERROR_CODES.PROVIDER_CONTAMINATION, path, "Provider, renderer, or local-path value is forbidden.");
    return;
  }
  for (const [key, item] of Object.entries(value)) {
    if (FORBIDDEN_KEYS.has(key.toLowerCase())) add(errors, ERROR_CODES.PROVIDER_CONTAMINATION, `${path}.${key}`, "Provider or renderer field is forbidden.");
    scanNeutrality(item, `${path}.${key}`, errors);
  }
}
function hasJointCycle(joints) {
  const parents = new Map(joints.map((joint) => [joint.jointId, joint.parentJointId || null]));
  for (const id of parents.keys()) {
    const seen = new Set(); let current = id;
    while (current) { if (seen.has(current)) return true; seen.add(current); current = parents.get(current); }
  }
  return false;
}
function capabilityIndex(value) {
  return {
    layer: new Map(value.layers.map((item) => [item.layerId, item])), joint: new Map(value.joints.map((item) => [item.jointId, item])),
    pivot: new Map(value.pivots.map((item) => [item.pivotId, item])), anchor: new Map(value.anchors.map((item) => [item.anchorId, item])),
    socket: new Map(value.sockets.map((item) => [item.socketId, item])), contactPoint: new Map(value.contactPoints.map((item) => [item.contactPointId, item])),
  };
}

function validateMotionAssetPackage(value, options = {}) {
  const errors = [];
  if (value?.contractName !== MOTION_ASSET_CONTRACT || value?.schemaVersion !== SCHEMA_VERSION || value?.phaseMarker !== PHASE_MARKER || !PACKAGE_KINDS.includes(value?.packageKind)) add(errors, ERROR_CODES.CONTRACT_INVALID, "package", "MotionAssetPackage schema is invalid.");
  const authority = AUTHORITIES.get(value?.identityAuthority?.assetId);
  if (!authority || authority.kind !== value?.identityAuthority?.kind) add(errors, ERROR_CODES.IDENTITY_UNKNOWN, "identityAuthority", "Identity authority is unknown.");
  else if (authority.sha256 !== value.identityAuthority.sha256) add(errors, ERROR_CODES.IDENTITY_SHA_MISMATCH, "identityAuthority.sha256", "Identity authority SHA does not match.");
  if (!value?.provenance || !Array.isArray(value.provenance.sources) || value.provenance.sources.length === 0 || typeof value.provenance.authorship !== "string") add(errors, ERROR_CODES.PROVENANCE_MISSING, "provenance", "Provenance is required.");
  if (!APPROVAL_STATES.includes(value?.approval?.state)) add(errors, ERROR_CODES.APPROVAL_INVALID, "approval", "Approval state is invalid.");
  if (!Array.isArray(value?.layers) || !Array.isArray(value?.joints) || !Array.isArray(value?.pivots) || !Array.isArray(value?.anchors) || !Array.isArray(value?.sockets) || !Array.isArray(value?.contactPoints) || !Array.isArray(value?.supportedActions)) add(errors, ERROR_CODES.CONTRACT_INVALID, "tracks", "Motion tracks must be arrays.");
  const safe = { layers: value?.layers || [], joints: value?.joints || [], pivots: value?.pivots || [], anchors: value?.anchors || [], sockets: value?.sockets || [], contactPoints: value?.contactPoints || [] };
  const index = capabilityIndex(safe);
  if (index.layer.size !== safe.layers.length) add(errors, ERROR_CODES.DUPLICATE_LAYER, "layers", "Layer IDs must be unique.");
  const drawOrders = new Set();
  for (const [position, layer] of safe.layers.entries()) {
    if (!SHA_PATTERN.test(layer.assetSha256 || "")) add(errors, ERROR_CODES.LAYER_SHA_INVALID, `layers[${position}].assetSha256`, "Layer SHA is invalid.");
    const expectedSha = options.assetCatalog?.[layer.assetId];
    if (expectedSha && expectedSha !== layer.assetSha256) add(errors, ERROR_CODES.LAYER_SHA_INVALID, `layers[${position}].assetSha256`, "Layer SHA does not match asset catalog.");
    if (!Number.isInteger(layer.drawOrder) || drawOrders.has(layer.drawOrder)) add(errors, ERROR_CODES.DRAW_ORDER_INVALID, `layers[${position}].drawOrder`, "Draw order must be a unique integer.");
    drawOrders.add(layer.drawOrder);
    if (!validBounds(layer.bounds)) add(errors, ERROR_CODES.COORDINATE_INVALID, `layers[${position}].bounds`, "Layer bounds must be normalized.");
    if (value.packageKind === "CHARACTER" && (layer.sourceIdentityAssetId !== value.identityAuthority?.assetId || layer.sourceIdentitySha256 !== value.identityAuthority?.sha256)) add(errors, ERROR_CODES.CROSS_CHARACTER_CONTAMINATION, `layers[${position}]`, "Layer identity authority is mixed or unknown.");
    if (layer.productionEligibility?.motionApproved === true && !layer.productionEligibility?.humanApprovalRecordId) add(errors, ERROR_CODES.PRODUCTION_ELIGIBILITY_UNAUTHORIZED, `layers[${position}].productionEligibility`, "Motion approval requires an explicit human record.");
  }
  for (const [position, pivot] of safe.pivots.entries()) if (!RESOLUTION_STATES.includes(pivot.status) || (pivot.status === "RESOLVED" && !validPoint(pivot.position))) add(errors, ERROR_CODES.COORDINATE_INVALID, `pivots[${position}]`, "Resolved pivots require normalized coordinates.");
  for (const [position, anchor] of safe.anchors.entries()) if (!RESOLUTION_STATES.includes(anchor.status) || (anchor.status === "RESOLVED" && (!validPoint(anchor.position) || !index.layer.has(anchor.ownerLayerId)))) add(errors, ERROR_CODES.COORDINATE_INVALID, `anchors[${position}]`, "Resolved anchors require a layer and normalized coordinates.");
  for (const [position, joint] of safe.joints.entries()) {
    if (!index.layer.has(joint.parentLayerId) || !index.layer.has(joint.childLayerId) || !index.pivot.has(joint.pivotId) || (joint.parentJointId && !index.joint.has(joint.parentJointId))) add(errors, ERROR_CODES.JOINT_HIERARCHY_INVALID, `joints[${position}]`, "Joint hierarchy references are invalid.");
  }
  if (hasJointCycle(safe.joints)) add(errors, ERROR_CODES.JOINT_CYCLE, "joints", "Joint hierarchy contains a cycle.");
  for (const [position, socket] of safe.sockets.entries()) if (!RESOLUTION_STATES.includes(socket.status) || (socket.status === "RESOLVED" && (!index.layer.has(socket.ownerLayerId) || !index.anchor.has(socket.anchorId)))) add(errors, ERROR_CODES.SOCKET_TARGET_INVALID, `sockets[${position}]`, "Socket target is invalid.");
  for (const [position, point] of safe.contactPoints.entries()) if (!RESOLUTION_STATES.includes(point.status) || (point.status === "RESOLVED" && (!index.layer.has(point.ownerLayerId) || !validPoint(point.position)))) add(errors, ERROR_CODES.COORDINATE_INVALID, `contactPoints[${position}]`, "Contact point is invalid.");
  for (const [position, action] of (value?.supportedActions || []).entries()) {
    if (!CAPABILITY_STATES.includes(action.status) || !Array.isArray(action.requirements)) add(errors, ERROR_CODES.ACTION_UNSUPPORTED, `supportedActions[${position}]`, "Action capability is invalid.");
    if (!action.sensory || action.sensory.flashing !== false || action.sensory.rapidMotion !== false || !Number.isInteger(action.sensory.repetitionCount) || action.sensory.repetitionCount < 0) add(errors, ERROR_CODES.SENSORY_INVALID, `supportedActions[${position}].sensory`, "Action sensory metadata is invalid.");
    if (action.status === "EXECUTABLE") for (const requirement of action.requirements) {
      const candidate = index[requirement.kind]?.get(requirement.id);
      if (!candidate) add(errors, requirement.kind === "socket" ? ERROR_CODES.SOCKET_MISSING : requirement.kind === "contactPoint" ? ERROR_CODES.CONTACT_POINT_MISSING : requirement.kind === "anchor" ? ERROR_CODES.PROP_ANCHOR_MISSING : requirement.kind === "layer" ? ERROR_CODES.MISSING_LAYER : ERROR_CODES.ACTION_REQUIREMENT_UNSATISFIED, `supportedActions[${position}].requirements`, `Required ${requirement.kind} is missing.`);
      else if (candidate.status === "UNRESOLVED") add(errors, requirement.kind === "pivot" ? ERROR_CODES.REQUIRED_PIVOT_UNRESOLVED : ERROR_CODES.ACTION_REQUIREMENT_UNSATISFIED, `supportedActions[${position}].requirements`, `Required ${requirement.kind} is unresolved.`);
    }
  }
  if (value?.approval?.state === "APPROVED_FOR_MOTION" && (value.approval?.humanApproved !== true || !value.approval?.approvedBy || !value.approval?.approvedAt || safe.layers.some((layer) => layer.productionEligibility?.motionApproved !== true))) add(errors, ERROR_CODES.PRODUCTION_ELIGIBILITY_UNAUTHORIZED, "approval", "APPROVED_FOR_MOTION requires explicit human approval of every layer.");
  scanNeutrality(value, "package", errors);
  const expected = value && typeof value === "object" ? sha256(Object.fromEntries(Object.entries(value).filter(([key]) => key !== "packageId" && key !== "integrity"))) : null;
  if (value?.packageId !== `motion_asset_${expected}` || value?.integrity?.algorithm !== "sha256" || value?.integrity?.semanticFingerprint !== expected) add(errors, ERROR_CODES.INTEGRITY_MISMATCH, "integrity", "Package integrity does not match canonical content.");
  return { valid: errors.length === 0, errors };
}

function assertValidMotionAssetPackage(value, options) {
  const result = validateMotionAssetPackage(value, options);
  if (!result.valid) { const error = new Error(result.errors.map((item) => item.code).join(", ")); error.code = "MOTION_ASSET_PACKAGE_INVALID"; error.errors = result.errors; throw error; }
  return value;
}

module.exports = { ERROR_CODES, validateMotionAssetPackage, assertValidMotionAssetPackage };
