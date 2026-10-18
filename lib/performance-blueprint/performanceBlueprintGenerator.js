"use strict";

const {
  PERFORMANCE_BLUEPRINT_CONTRACT_NAME,
  PERFORMANCE_BLUEPRINT_CONTRACT_VERSION,
  PERFORMANCE_BLUEPRINT_PRODUCER,
} = require("./types");

function buildPerformanceBlueprint(context) {
  const timestamp = new Date().toISOString();
  const performanceBlueprintId = `${context.lessonBlueprint.childId}_${context.lessonBlueprint.targetSkillId}_performance_${Date.now()}`;

  return {
    contractName: PERFORMANCE_BLUEPRINT_CONTRACT_NAME,
    contractVersion: PERFORMANCE_BLUEPRINT_CONTRACT_VERSION,
    producedAt: timestamp,
    producer: PERFORMANCE_BLUEPRINT_PRODUCER,
    schemaStatus: "active",
    performanceBlueprintId,
    performanceId: performanceBlueprintId,
    lessonBlueprintId: context.lessonBlueprint.lessonBlueprintId,
    lessonId: context.lessonBlueprint.lessonId,
    childId: context.lessonBlueprint.childId,
    graphVersion: context.graphVersion,
    generatedAt: timestamp,
    sceneOrder: context.scenePerformances.map((scenePerformance, index) => ({
      sceneId: scenePerformance.sceneId,
      order: index + 1,
    })),
    scenePerformances: context.scenePerformances,
    caregiverRoles: context.scenePerformances.map((scenePerformance) => ({
      sceneId: scenePerformance.sceneId,
      role: scenePerformance.caregiverIntent.role,
      promptLevel: scenePerformance.caregiverIntent.promptLevel,
      supportType: scenePerformance.caregiverIntent.supportType,
      instructions: scenePerformance.caregiverIntent.instructions,
    })),
    learnerExpectations: context.scenePerformances.map((scenePerformance) => ({
      sceneId: scenePerformance.sceneId,
      expectedAction: scenePerformance.learnerExpectation.expectedAction,
      successCriteria: scenePerformance.learnerExpectation.successCriteria,
      partialSuccessCriteria: scenePerformance.learnerExpectation.partialSuccessCriteria,
    })),
    timingPlan: context.timingPlan,
    transitionPlan: context.transitionPlan,
    assessmentMoments: context.assessmentMoments,
    fallbackPaths: context.fallbackPaths,
    explanation: context.explanation,
  };
}

module.exports = {
  buildPerformanceBlueprint,
};
