"use strict";

const { LESSON_DIFFICULTY, LESSON_TEACHING_METHOD } = require("./lessonComposerTypes");

function inferDifficulty(context) {
  const readiness = String(context.growthPlan?.adaptiveDifficulty?.recommendedState || "").toLowerCase();
  const transitionTolerance = String(
    context.developmentSnapshot?.engagementProfile?.transitionTolerance || "medium"
  ).toLowerCase();

  if (readiness.includes("pause") || transitionTolerance === "low") {
    return LESSON_DIFFICULTY.FOUNDATIONAL;
  }
  if (readiness.includes("increase")) {
    return LESSON_DIFFICULTY.BUILDING_INDEPENDENCE;
  }
  return LESSON_DIFFICULTY.SUPPORTED_PRACTICE;
}

function buildLearnerProfileSummary(context) {
  return {
    childId: context.childId,
    communicationSupports: context.developmentSnapshot.communicationProfile?.receptiveSupportNeeds || [],
    expressiveStyle: context.developmentSnapshot.communicationProfile?.expressiveStyle || [],
    sensoryLoadTolerance: context.developmentSnapshot.sensoryProfile?.sensoryLoadTolerance || "medium",
    attentionProfile: context.developmentSnapshot.attentionEstimate?.level || "moderate",
    engagementProfile: {
      preferredLessonLengthMinutes:
        context.developmentSnapshot.engagementProfile?.preferredLessonLengthMinutes || 6,
      transitionTolerance: context.developmentSnapshot.engagementProfile?.transitionTolerance || "medium",
    },
    reinforcementSupports:
      context.developmentSnapshot.reinforcementProfile?.effectiveReinforcers?.map((entry) => entry.reinforcerId) || [],
  };
}

function generateLessonGoal(context) {
  const difficultyLevel = inferDifficulty(context);
  const estimatedDurationSeconds = 48;

  return {
    lessonTitle: "Brush Hair with Yimma",
    lessonGoal: {
      skillId: context.skillId,
      summary: "Teach the child to find the hairbrush, place it at the top of the hair, and brush downward calmly.",
      whyItMatters: "Brushing hair supports daily self-care, body awareness, and calm grooming routines.",
    },
    learningOutcome: {
      targetSkill: context.skillId,
      independentActionGoal: "Child practices a slow downward brush stroke with reduced support over time.",
      observableUnderstanding: [
        "Child can identify the hairbrush before use.",
        "Child can show where the brush starts on the hair.",
        "Child can attempt a downward brushing motion.",
      ],
    },
    difficultyLevel,
    estimatedDurationSeconds,
    teachingMethod: LESSON_TEACHING_METHOD.VISUAL_MODELING_WITH_GUIDED_PRACTICE,
    learnerProfileSummary: buildLearnerProfileSummary(context),
  };
}

module.exports = {
  generateLessonGoal,
};
