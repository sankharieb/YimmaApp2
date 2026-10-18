"use strict";

function buildOcclusionAwareLayerPlan(resolution) {
  const relationship = resolution.relationship;
  const grip = resolution.gripLayerResolution;
  if (grip.status !== "READY") return { status: "BLOCKED", executable: false, layers: [], blockerCodes: grip.blockerCodes };
  return {
    status: "READY",
    executable: true,
    layers: relationship.layering.map((layerRole, order) => {
      const source = layerRole === "CHARACTER_BASE" ? grip.baseLayer
        : layerRole === "HAND_BACK" ? grip.handBackRegion
          : layerRole === "HAND_FRONT" ? grip.handFrontRegion : null;
      return {
        layerRole,
        order,
        layerPath: source?.layerPath || null,
        layerSha256: source?.layerSha256 || null,
        sourcePixelPolicy: source ? "REUSE_SOURCE_PIXELS_ONLY" : "AUTHORITATIVE_ENTITY_SOURCE",
      };
    }),
    syntheticPixelsCreated: false,
    anatomyModified: false,
    blockerCodes: [],
  };
}

module.exports = { buildOcclusionAwareLayerPlan };
