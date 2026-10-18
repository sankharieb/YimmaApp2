"use strict";

const {
  DIRECTOR_BRAIN_CONTRACT_NAME,
  DIRECTOR_BRAIN_CONTRACT_VERSION,
  DIRECTOR_BRAIN_PRODUCER,
} = require("./types");

function buildDirectionBlueprint(context) {
  const timestamp = new Date().toISOString();
  const directionBlueprintId = `${context.performanceBlueprint.childId}_${context.targetSkillId}_direction_${Date.now()}`;

  const sceneDirections = context.performanceBlueprint.scenePerformances.map((scenePerformance, index) => {
    const cameraPlan = context.cameraPlans.find((entry) => entry.sceneId === scenePerformance.sceneId);
    const compositionPlan = context.compositionPlans.find((entry) => entry.sceneId === scenePerformance.sceneId);
    const attentionPlan = context.attentionGuidance.find((entry) => entry.sceneId === scenePerformance.sceneId);
    const pacingPlan = context.pacingPlans.find((entry) => entry.sceneId === scenePerformance.sceneId);
    const sensoryPlan = context.sensorySafetyPlans.find((entry) => entry.sceneId === scenePerformance.sceneId);

    return {
      sceneId: scenePerformance.sceneId,
      order: index + 1,
      teachingPurpose: scenePerformance.purpose,
      educationalIntent: scenePerformance.educationalIntent,
      yimmaIntent: {
        action: scenePerformance.yimmaIntent.action,
        behaviorIds: [...scenePerformance.yimmaIntent.yimmaBehaviorIds],
        emotion: scenePerformance.yimmaIntent.emotion,
      },
      learnerIntent: {
        expectedActions: [...scenePerformance.learnerExpectation.expectedAction],
      },
      instructionalDemonstration: scenePerformance.instructionalDemonstration
        ? JSON.parse(JSON.stringify(scenePerformance.instructionalDemonstration))
        : null,
      caregiverRole: scenePerformance.caregiverIntent.role,
      cinematicIntent: `Stage ${scenePerformance.purpose} so the learner can clearly notice ${compositionPlan.primaryFocus}.`,
      cameraPlanId: cameraPlan.cameraPlanId,
      compositionPlanId: compositionPlan.compositionPlanId,
      attentionGuidancePlanId: attentionPlan.attentionGuidancePlanId,
      pacingPlanId: pacingPlan.pacingPlanId,
      sensorySafetyPlanId: sensoryPlan.sensorySafetyPlanId,
      emphasisTarget: compositionPlan.primaryFocus,
    };
  });

  return {
    contractName: DIRECTOR_BRAIN_CONTRACT_NAME,
    contractVersion: DIRECTOR_BRAIN_CONTRACT_VERSION,
    producedAt: timestamp,
    producer: DIRECTOR_BRAIN_PRODUCER,
    schemaStatus: "active",
    directionBlueprintId,
    performanceBlueprintId: context.performanceBlueprint.performanceBlueprintId,
    childId: context.performanceBlueprint.childId,
    graphVersion: context.graphVersion,
    generatedAt: timestamp,
    sceneDirections,
    cameraPlans: context.cameraPlans,
    compositionPlans: context.compositionPlans,
    attentionGuidance: context.attentionGuidance,
    pacingPlans: context.pacingPlans,
    sensorySafetyPlans: context.sensorySafetyPlans,
    continuityPlan: context.continuityPlan,
    explanation: context.explanation,
  };
}

module.exports = {
  buildDirectionBlueprint,
};
