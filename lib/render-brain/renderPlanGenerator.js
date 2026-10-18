"use strict";

const {
  RENDER_PLAN_CONTRACT_NAME,
  RENDER_PLAN_CONTRACT_VERSION,
  RENDER_BRAIN_PRODUCER,
} = require("./types");

function buildRenderSteps(directionBlueprint, characterPerformance, mediaType) {
  return [
    {
      order: 1,
      step: "validate_upstream_contracts",
      explanation: "Validate approved direction and character-performance contracts before planning.",
    },
    {
      order: 2,
      step: "select_media_type",
      explanation: `Selected ${mediaType} based on lesson duration, motion needs, and safety-first simplification.`,
    },
    {
      order: 3,
      step: "derive_scene_requests",
      explanation: `Mapped ${characterPerformance.scenePerformances.length} scene performances into provider-neutral render scenes.`,
    },
    {
      order: 4,
      step: "define_quality_and_provenance_requirements",
      explanation: `Traceability is preserved back to ${directionBlueprint.directionBlueprintId} and ${characterPerformance.characterPerformanceId}.`,
    },
  ];
}

function generateRenderPlan({
  directionBlueprint,
  characterPerformance,
  mediaTypeDecision,
  capabilityMatch,
  fallbackPlan,
  qualityRequirements,
}) {
  const timestamp = new Date().toISOString();
  const renderPlanId = `${characterPerformance.childId}_${characterPerformance.characterPerformanceId}_render_${Date.now()}`;

  return {
    contractName: RENDER_PLAN_CONTRACT_NAME,
    contractVersion: RENDER_PLAN_CONTRACT_VERSION,
    producedAt: timestamp,
    producer: RENDER_BRAIN_PRODUCER,
    renderPlanId,
    directionBlueprintId: directionBlueprint.directionBlueprintId,
    characterPerformanceId: characterPerformance.characterPerformanceId,
    characterBibleVersion: characterPerformance.characterBibleVersion,
    childId: characterPerformance.childId,
    targetSkillId: characterPerformance.targetSkillId,
    lessonId: characterPerformance.lessonId,
    performanceId: characterPerformance.performanceId,
    selectedMediaType: mediaTypeDecision.mediaType,
    mediaTypeDecision,
    capabilityRequirements: capabilityMatch,
    providerSelectionCriteria: {
      requiredCapabilities: capabilityMatch.requiredCapabilities,
      optionalCapabilities: capabilityMatch.optionalCapabilities,
      minimumMatchConfidence: capabilityMatch.matchConfidence,
      selectionPolicy: "capability_first_provider_neutral",
    },
    renderSteps: buildRenderSteps(directionBlueprint, characterPerformance, mediaTypeDecision.mediaType),
    qualityRequirements,
    fallbackPlan,
    provenanceRequirements: {
      executionMode: "planning_only",
      requiresUpstreamTraceability: true,
      requiresQualityReport: true,
      requiresAssetRecord: true,
      sourceRefs: [directionBlueprint.directionBlueprintId, characterPerformance.characterPerformanceId],
    },
    explanation: {
      summary: `Render Brain selected ${mediaTypeDecision.mediaType} for ${characterPerformance.characterPerformanceId}.`,
      mediaTypeReason: mediaTypeDecision.reason,
      capabilityReason: capabilityMatch.matchReason,
      fallbackReason: fallbackPlan.explanation,
      sourceReferences: {
        directionBlueprintId: directionBlueprint.directionBlueprintId,
        characterPerformanceId: characterPerformance.characterPerformanceId,
        sceneCount: characterPerformance.scenePerformances.length,
      },
    },
    generatedAt: timestamp,
  };
}

module.exports = {
  generateRenderPlan,
};
