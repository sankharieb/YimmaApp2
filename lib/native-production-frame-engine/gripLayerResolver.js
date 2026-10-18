"use strict";

const { validateInteractionOcclusionMetadata } = require("./interactionOcclusionContract");

function intersects(a, b) {
  return a.x < b.x + b.width && a.x + a.width > b.x && a.y < b.y + b.height && a.y + a.height > b.y;
}

function intersectionArea(a, b) {
  if (!intersects(a, b)) return 0;
  return Math.max(0, Math.min(a.x + a.width, b.x + b.width) - Math.max(a.x, b.x))
    * Math.max(0, Math.min(a.y + a.height, b.y + b.height) - Math.max(a.y, b.y));
}

function resolveGripLayers(input) {
  const validation = validateInteractionOcclusionMetadata(input.metadata, input.actorReference);
  const blockers = [...validation.errors];
  const assessment = input.metadata?.decompositionAssessment;
  const regions = input.metadata?.regions || [];
  const backLayerRole = input.backLayerRole || "HAND_BACK";
  const frontLayerRole = input.frontLayerRole || "HAND_FRONT";
  const gripRegion = regions.find((region) => region.semanticRegion === "EMPTY_HANDLE_CHANNEL")
    || regions.find((region) => region.semanticRegion === input.actorRegion && region.layerRole === backLayerRole)
    || regions.find((region) => region.semanticRegion === input.actorRegion);
  const backRegion = regions.find((region) => region.layerRole === backLayerRole) || null;
  const frontRegion = regions.find((region) => region.layerRole === frontLayerRole) || null;
  if (assessment?.status === "BLOCKED_GRIP_DECOMPOSITION_NOT_AVAILABLE") blockers.push("BLOCKED_GRIP_DECOMPOSITION_NOT_AVAILABLE");
  if (!backRegion) blockers.push("HAND_BACK_REGION_MISSING");
  if (!frontRegion) blockers.push("HAND_FRONT_REGION_MISSING");
  const objectBounds = input.objectBounds || null;
  const gripBounds = gripRegion?.frameBounds || gripRegion?.normalizedBounds || null;
  const objectIntersectsGripRegion = Boolean(objectBounds && gripBounds && intersects(objectBounds, gripBounds));
  if (backRegion && frontRegion && !objectIntersectsGripRegion) blockers.push("OBJECT_GRIP_INTERSECTION_MISSING");
  const frontBounds = frontRegion?.frameBounds || frontRegion?.normalizedBounds || null;
  const frontIntersectionArea = objectBounds && frontBounds ? intersectionArea(objectBounds, frontBounds) : 0;
  const objectPartiallyOccluded = Boolean(frontIntersectionArea > 0 && objectBounds && frontIntersectionArea < objectBounds.width * objectBounds.height);
  if (frontRegion && input.requiresPartialObjectOcclusion && !objectPartiallyOccluded) blockers.push("REQUIRED_PARTIAL_OCCLUSION_MISSING");
  const visibleFraction = Number.isFinite(input.objectVisibleFraction) ? input.objectVisibleFraction : null;
  if (visibleFraction !== null && visibleFraction < (input.minimumVisibleFraction ?? 0.35)) blockers.push("OBJECT_VISIBILITY_INSUFFICIENT");
  const blockerCodes = [...new Set(blockers)].sort();
  return {
    status: blockerCodes.length ? "BLOCKED" : "READY",
    decompositionStatus: assessment?.status || "UNKNOWN",
    gripRegion,
    handBackRegion: backRegion,
    handFrontRegion: frontRegion,
    baseLayer: input.metadata?.baseLayer || null,
    objectIntersectsGripRegion,
    objectPartiallyOccluded,
    objectVisibleFraction: visibleFraction,
    visibleGripEvidence: blockerCodes.length === 0 && objectIntersectsGripRegion && objectPartiallyOccluded,
    sourcePixelReuseOnly: input.metadata?.syntheticAnatomyCreated === false,
    blockerCodes,
  };
}

module.exports = { intersects, intersectionArea, resolveGripLayers };
