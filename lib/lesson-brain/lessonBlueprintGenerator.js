"use strict";

const {
  LESSON_BLUEPRINT_CONTRACT_NAME,
  LESSON_BLUEPRINT_CONTRACT_VERSION,
  LESSON_BLUEPRINT_PRODUCER,
} = require("./types");
const { buildYimmaLedTeachingEpisode } = require("../instructional-models/yimmaLedTeachingEpisode");

function buildInstructionalStrategy(teachingStrategy) {
  const items = [
    {
      strategyId: teachingStrategy.primaryStrategyId,
      role: "primary",
    },
  ];

  for (const strategyId of teachingStrategy.secondaryStrategyIds) {
    items.push({
      strategyId,
      role: "secondary",
    });
  }

  return items;
}

function buildLessonBlueprint(context) {
  const timestamp = new Date().toISOString();
  const lessonBlueprintId = `${context.childId}_${context.targetSkillId}_lesson_${Date.now()}`;

  const episodeBeatPlan = buildYimmaLedTeachingEpisode({ targetSkillId: context.targetSkillId });
  return {
    contractName: LESSON_BLUEPRINT_CONTRACT_NAME,
    contractVersion: LESSON_BLUEPRINT_CONTRACT_VERSION,
    producedAt: timestamp,
    producer: LESSON_BLUEPRINT_PRODUCER,
    schemaStatus: "active",
    lessonBlueprintId,
    lessonId: lessonBlueprintId,
    childId: context.childId,
    targetSkillId: context.targetSkillId,
    graphVersion: context.graphVersion,
    generatedAt: timestamp,
    objective: context.objective,
    prerequisiteStatus: context.prerequisiteStatus,
    teachingStrategy: context.teachingStrategy,
    instructionalStrategy: buildInstructionalStrategy(context.teachingStrategy),
    lessonStructure: context.lessonStructure,
    reinforcementPlan: context.reinforcementPlan,
    assessmentPlan: context.assessmentPlan,
    adaptationRules: context.adaptationRules,
    caregiverRole: context.caregiverRole,
    caregiverParticipation: context.caregiverRole,
    completionCriteria: context.completionCriteria,
    sceneRequirements: context.lessonStructure.scenePlans.map((scenePlan) => ({
      sceneId: scenePlan.sceneId,
      purpose: scenePlan.purpose,
      learningObjective: scenePlan.learningObjective,
    })),
    episodeBeatPlan,
    reviewRecommendation: {
      recommended: context.prerequisiteStatus.overallStatus !== "clear",
      reason:
        context.prerequisiteStatus.overallStatus !== "clear"
          ? "Prerequisites still need review support before full independence."
          : "Current lesson can continue forward without extra prerequisite review.",
    },
    explanation: context.explanation,
  };
}

module.exports = {
  buildLessonBlueprint,
};
