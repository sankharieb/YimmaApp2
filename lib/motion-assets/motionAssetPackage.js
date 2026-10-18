"use strict";

const { sha256 } = require("../learning-episode-timeline/canonicalSerialization");
const { MOTION_ASSET_CONTRACT, SCHEMA_VERSION, PHASE_MARKER, COORDINATE_SPACE } = require("./constants");
const { assertValidMotionAssetPackage } = require("./motionAssetValidator");

function clone(value) { return JSON.parse(JSON.stringify(value)); }

function buildMotionAssetPackage(input, options = {}) {
  const body = {
    contractName: MOTION_ASSET_CONTRACT, schemaVersion: SCHEMA_VERSION, phaseMarker: PHASE_MARKER,
    packageKind: input.packageKind, character: clone(input.character), identityAuthority: clone(input.identityAuthority), coordinateSpace: clone(input.coordinateSpace || COORDINATE_SPACE),
    layers: clone(input.layers || []), joints: clone(input.joints || []), pivots: clone(input.pivots || []), anchors: clone(input.anchors || []), sockets: clone(input.sockets || []), contactPoints: clone(input.contactPoints || []),
    supportedActions: clone(input.supportedActions || []), constraints: clone(input.constraints || []), provenance: clone(input.provenance), approval: clone(input.approval),
  };
  const fingerprint = sha256(body);
  const value = { ...body, packageId: `motion_asset_${fingerprint}`, integrity: { algorithm: "sha256", canonicalization: "stable_json_v1", semanticFingerprint: fingerprint } };
  return assertValidMotionAssetPackage(value, options);
}

module.exports = { buildMotionAssetPackage };
