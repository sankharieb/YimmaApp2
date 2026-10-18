"use strict";

const {
  CHARACTER_PERFORMANCE_CONTRACT_NAME,
  CHARACTER_PERFORMANCE_CONTRACT_VERSION,
  CHARACTER_BRAIN_PRODUCER,
} = require("./types");

function buildCharacterPerformance(context) {
  const timestamp = new Date().toISOString();
  const characterPerformanceId = `${context.directionBlueprint.childId}_${context.targetSkillId}_character_${Date.now()}`;

  const scenePerformances = context.directionBlueprint.sceneDirections.map((sceneDirection, index) => {
    const expressionPlan = context.expressionPlan.find((entry) => entry.sceneId === sceneDirection.sceneId);
    const gesturePlan = context.gesturePlan.find((entry) => entry.sceneId === sceneDirection.sceneId);
    const posePlan = context.posePlan.find((entry) => entry.sceneId === sceneDirection.sceneId);
    const gazePlan = context.gazePlan.find((entry) => entry.sceneId === sceneDirection.sceneId);
    const speechBehavior = context.speechBehavior.find((entry) => entry.sceneId === sceneDirection.sceneId);
    const emotionalPerformance = context.emotionalPerformance.find((entry) => entry.sceneId === sceneDirection.sceneId);
    const sceneDurationMs = Math.max(
      expressionPlan.durationMs,
      gesturePlan.durationMs,
      posePlan.durationMs,
      emotionalPerformance.durationMs
    );

    return {
      sceneId: sceneDirection.sceneId,
      poseId: posePlan.poseId,
      expressionId: expressionPlan.expressionId,
      emotionId: emotionalPerformance.targetEmotion,
      gestureIds: [gesturePlan.gestureId],
      gazeTarget: gazePlan.gazeTarget || null,
      speechIntent: speechBehavior.speechIntent || null,
      instructionalDemonstration: sceneDirection.instructionalDemonstration
        ? JSON.parse(JSON.stringify(sceneDirection.instructionalDemonstration))
        : null,
      timing: {
        startMs: index * 1000,
        durationMs: sceneDurationMs,
      },
      animationCues: [
        `pose:${posePlan.poseId}`,
        `gesture:${gesturePlan.gestureId}`,
        `emotion:${emotionalPerformance.targetEmotion}`,
        `gaze:${gazePlan.attentionShift}`,
      ],
    };
  });

  return {
    contractName: CHARACTER_PERFORMANCE_CONTRACT_NAME,
    contractVersion: CHARACTER_PERFORMANCE_CONTRACT_VERSION,
    producedAt: timestamp,
    producer: CHARACTER_BRAIN_PRODUCER,
    schemaStatus: "active",
    characterPerformanceId,
    directionBlueprintId: context.directionBlueprint.directionBlueprintId,
    lessonId: context.directionBlueprint.performanceBlueprintId,
    performanceId: context.directionBlueprint.performanceBlueprintId,
    childId: context.directionBlueprint.childId,
    targetSkillId: context.targetSkillId,
    characterId: context.characterBible.characterIdentity.canonicalIdentifier,
    characterBibleVersion: context.characterBible.characterBibleVersion,
    generatedAt: timestamp,
    scenePerformances,
    expressionPlan: context.expressionPlan,
    gesturePlan: context.gesturePlan,
    posePlan: context.posePlan,
    gazePlan: context.gazePlan,
    speechBehavior: context.speechBehavior,
    emotionalPerformance: context.emotionalPerformance,
    accessibilityAdjustments: context.accessibilityAdjustments,
    consistencyValidation: context.consistencyValidation,
    explanation: context.explanation,
  };
}

module.exports = {
  buildCharacterPerformance,
};
