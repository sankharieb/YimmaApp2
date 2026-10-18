"use strict";

const { validateLearnerAssetSafety } = require("../yimma-studio/learner-reference-pack");

const BRUSH_HAIR_REFERENCE_GROUPS = Object.freeze([
  { groupId: "bathroom_environment", category: "environment", semanticName: "bathroom", sceneImpact: [3, 4], requiresTransparency: false },
  { groupId: "canonical_yimma_identity", category: "canonical", semanticName: "front", characterId: "yimma", sceneImpact: [3, 4], requiresTransparency: true },
  { groupId: "hairbrush_teaching_object", category: "object", semanticName: "hair_brush", sceneImpact: [3, 4], requiresTransparency: true },
  { groupId: "generic_learner_canonical", category: "learner", semanticName: "generic_stylized_child", sceneImpact: [3, 4], requiresTransparency: true, learnerAsset: true },
  { groupId: "learner_brush_hair_start", category: "learner_pose", semanticName: "brush_hair_start", sceneImpact: [3], requiresTransparency: true, learnerAsset: true },
  { groupId: "learner_brush_hair_downward", category: "learner_pose", semanticName: "brush_hair_downward", sceneImpact: [4], requiresTransparency: true, learnerAsset: true },
]);

const REMEDIATION_HISTORY = Object.freeze([
  {
    assetId: "environment_bathroom_v1_var1",
    path: "assets/environments/background/background_bathroom.png",
    action: "PIXEL_PRESERVING_FORMAT_CORRECTION",
    previousDetectedFormat: "jpeg",
    previousSha256: "5b368ee10e99befc768c6e35885b81b3982c365ad2c19ed27f8558e754a97e23",
    decodedPixelSha256Before: "ac8e0fba6a58fed2a071f68cba749005ddfbf7885c01eb65756d315a9ac2bc57",
    decodedPixelSha256After: "ac8e0fba6a58fed2a071f68cba749005ddfbf7885c01eb65756d315a9ac2bc57",
    artworkChanged: false,
  },
]);

function candidateDetails(asset, group) {
  const rejectionReasons = [];
  if (asset.fileExists !== true) rejectionReasons.push("FILE_MISSING");
  if (asset.extensionMatchesDetectedFormat !== true) rejectionReasons.push("EXTENSION_DOES_NOT_MATCH_DETECTED_FORMAT");
  if (group.requiresTransparency && asset.format !== "png") rejectionReasons.push("TRANSPARENT_REFERENCE_MUST_BE_PNG");
  if (group.requiresTransparency && asset.hasAlpha !== true) rejectionReasons.push("ALPHA_CHANNEL_REQUIRED");
  if (group.requiresTransparency && asset.hasTransparentPixels !== true) rejectionReasons.push("TRANSPARENT_PIXELS_REQUIRED");
  if (asset.editoriallyApproved !== true) rejectionReasons.push("EDITORIAL_APPROVAL_REQUIRED");
  if (asset.technicallyUsable !== true) rejectionReasons.push("TECHNICAL_USABILITY_REQUIRED");
  if (asset.productionEligible !== true) rejectionReasons.push("PRODUCTION_ELIGIBILITY_REQUIRED");
  if (group.learnerAsset) {
    rejectionReasons.push(...validateLearnerAssetSafety(asset).errors.map((error) => error.code));
  }
  return {
    assetId: asset.assetId,
    repositoryPath: asset.path,
    detectedFormat: asset.format,
    width: asset.width,
    height: asset.height,
    hasAlpha: asset.hasAlpha === true,
    hasTransparentPixels: asset.hasTransparentPixels === true,
    editoriallyApproved: asset.editoriallyApproved === true,
    technicallyUsable: asset.technicallyUsable === true,
    productionEligible: asset.productionEligible === true,
    preferred: asset.preferred === true,
    sha256: asset.sha256 || null,
    rejectionReasons: [...new Set(rejectionReasons)].sort(),
  };
}

function manualActionFor(group, selected) {
  if (group.groupId === "canonical_yimma_identity") {
    return {
      issue: "Approved canonical Yimma file is opaque JPEG data under a PNG filename.",
      requiredAction: "Manually isolate the existing approved Yimma artwork, preserve identity and edges, and export a genuine transparent PNG with real transparent pixels.",
      canBeFixedWithoutNewArtwork: true,
      newArtworkNeeded: false,
    };
  }
  if (group.groupId === "hairbrush_teaching_object") {
    return {
      issue: "Approved preferred hairbrush file is opaque JPEG data under a PNG filename.",
      requiredAction: "Manually remove only the white background from the approved v2 hairbrush and export a genuine transparent PNG without redesigning the brush.",
      canBeFixedWithoutNewArtwork: true,
      newArtworkNeeded: false,
    };
  }
  if (group.learnerAsset) {
    return {
      issue: "No approved synthetic learner artwork exists for this required reference slot.",
      requiredAction: `Create and editorially approve original GENERIC_STYLIZED_CHILD artwork for ${group.semanticName} using the V1 learner visual lock and synthetic non-personal provenance.`,
      canBeFixedWithoutNewArtwork: false,
      newArtworkNeeded: true,
    };
  }
  return {
    issue: selected ? selected.rejectionReasons.join(", ") : "No candidate exists.",
    requiredAction: "Resolve the listed Studio eligibility failures without weakening validation.",
    canBeFixedWithoutNewArtwork: false,
    newArtworkNeeded: true,
  };
}

function buildBrushHairAssetReadinessReport(registry) {
  const groups = BRUSH_HAIR_REFERENCE_GROUPS.map((group) => {
    const candidates = registry.assets
      .filter((asset) => asset.category === group.category && asset.semanticName === group.semanticName)
      .filter((asset) => !group.characterId || asset.characterId === group.characterId)
      .map((asset) => candidateDetails(asset, group))
      .sort((left, right) => Number(right.preferred) - Number(left.preferred) || left.assetId.localeCompare(right.assetId));
    const selected = candidates.find((candidate) => candidate.preferred) || candidates[0] || null;
    const ready = Boolean(selected?.productionEligible && selected.rejectionReasons.length === 0);
    const action = ready ? null : manualActionFor(group, selected);
    return {
      ...group,
      status: ready ? "READY" : "BLOCKED",
      candidates,
      selectedCandidate: selected,
      technicalStatus: selected?.technicallyUsable === true,
      editorialStatus: selected?.editoriallyApproved === true,
      productionEligibility: selected?.productionEligible === true,
      manualRemediationNeeded: !ready,
      newArtworkNeeded: action?.newArtworkNeeded === true,
      blockingReason: ready ? null : selected?.rejectionReasons.length ? selected.rejectionReasons : ["NO_CANDIDATE_FOUND"],
    };
  });
  const statusForScene = (sceneIndex) => {
    const required = groups.filter((group) => group.sceneImpact.includes(sceneIndex));
    const blockers = required.filter((group) => group.status !== "READY").map((group) => group.groupId);
    return { sceneIndex, status: blockers.length === 0 ? "READY" : "BLOCKED", blockers };
  };
  return {
    contractName: "BrushHairAssetReadinessReport",
    schemaVersion: "1.0.0",
    registryVersion: registry.registryVersion,
    registryGeneratedAt: registry.generatedAt,
    requiredReferenceGroups: groups,
    sceneReadiness: [statusForScene(3), statusForScene(4)],
    remediationHistory: REMEDIATION_HISTORY,
  };
}

function buildBrushHairAssetRemediationQueue(report) {
  const items = report.requiredReferenceGroups
    .filter((group) => group.status === "BLOCKED")
    .map((group) => ({
      groupId: group.groupId,
      assetId: group.selectedCandidate?.assetId || null,
      path: group.selectedCandidate?.repositoryPath || null,
      ...manualActionFor(group, group.selectedCandidate),
      sceneImpact: group.sceneImpact,
      blockingReason: group.blockingReason,
    }));
  return {
    contractName: "BrushHairAssetRemediationQueue",
    schemaVersion: "1.0.0",
    registryVersion: report.registryVersion,
    registryGeneratedAt: report.registryGeneratedAt,
    items,
  };
}

module.exports = {
  BRUSH_HAIR_REFERENCE_GROUPS,
  REMEDIATION_HISTORY,
  buildBrushHairAssetReadinessReport,
  buildBrushHairAssetRemediationQueue,
};
