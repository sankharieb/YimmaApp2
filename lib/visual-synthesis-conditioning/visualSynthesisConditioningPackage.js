"use strict";

function createVisualSynthesisConditioningPackage(input) {
  return Object.freeze({
    contractName: "VisualSynthesisConditioningPackage",
    schemaVersion: "1.0.0",
    packageId: input.packageId,
    sourceVisualSceneSpecificationId: input.sourceVisualSceneSpecificationId,
    sceneId: input.sceneId,
    lessonId: input.lessonId,
    identityConditioning: input.identityConditioning,
    entityRegions: input.entityRegions,
    poseGuidance: input.poseGuidance,
    relationshipGraph: input.relationshipGraph,
    contactMap: input.contactMap,
    depthIntent: input.depthIntent,
    attentionMap: input.attentionMap,
    styleConstraints: input.styleConstraints,
    continuityConstraints: input.continuityConstraints,
    sensoryConstraints: input.sensoryConstraints,
    negativeConstraints: input.negativeConstraints,
    outputRequirements: input.outputRequirements,
    synthesisComplexity: input.synthesisComplexity,
    renderStrategy: input.renderStrategy,
    capabilityManifest: input.capabilityManifest,
    readiness: input.readiness,
    provenance: input.provenance,
    deterministicHash: input.deterministicHash,
  });
}

module.exports = {
  createVisualSynthesisConditioningPackage,
};
