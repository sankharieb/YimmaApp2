"use strict";

const {
  LESSON_COMPOSER_CONTRACT_TYPE,
  LESSON_COMPOSER_CONTRACT_VERSION,
  LESSON_COMPOSER_PRODUCER,
  LESSON_COMPOSER_BUILD_VERSION,
} = require("./lessonComposerTypes");

function buildProductionRequirements(context) {
  return {
    providerNeutral: true,
    characterIdentityRequirements: {
      characterId: "yimma",
      characterBibleVersion: context.characterVersion.characterBibleVersion,
      identityLockRequired: true,
      immutableTraits: [
        "same Yimma identity in every scene",
        "canonical expression/gesture/pose constraints",
        "no redesign, poster, flashcard, or sticker treatment",
      ],
    },
    assetRequirements: {
      requiredObjects: ["hairbrush_object", "bathroom_mirror_counter"],
      childRepresentation: "neutral_non_provider_specific",
      visualMode: "scene_based_instruction",
    },
    cameraRequirements: {
      pacing: "slow_and_predictable",
      framing: "teaching_action_readable",
      avoid: ["rapid_motion", "sensory_overload", "poster_layouts"],
    },
    audioRequirements: {
      narrationStyle: "short_calm_language",
      soundscape: "low_stimulation",
      avoid: ["startling_effects", "crowded_sound_design"],
    },
    minimumQualityTiers: {
      educationalClarity: "required",
      sensorySafety: "required",
      characterIdentityConsistency: "required",
    },
    sourceArtifacts: {
      graphVersion: context.graphVersion,
      lessonBlueprintId: context.lessonBlueprint.lessonBlueprintId,
      performanceBlueprintId: context.performanceBlueprint.performanceBlueprintId,
      directionBlueprintId: context.directionBlueprint.directionBlueprintId,
      characterPerformanceId: context.characterPerformance.characterPerformanceId,
    },
  };
}

function buildExplanation(context, sceneBlueprints) {
  return {
    summary: `Lesson Composer turned production brain outputs into a child-facing lesson package for ${context.skillId}.`,
    buildVersion: LESSON_COMPOSER_BUILD_VERSION,
    sourceContracts: {
      lessonBlueprintId: context.lessonBlueprint.lessonBlueprintId,
      performanceBlueprintId: context.performanceBlueprint.performanceBlueprintId,
      directionBlueprintId: context.directionBlueprint.directionBlueprintId,
      characterPerformanceId: context.characterPerformance.characterPerformanceId,
      graphVersion: context.graphVersion,
    },
    sequencingReason: "The package starts with predictability, teaches object identification, models placement and motion, then shifts to child practice and calm review.",
    sensoryReason: context.sensoryAdaptations.globalAdaptations,
    sceneReasons: sceneBlueprints.map((scene) => ({
      sceneId: scene.sceneId,
      purpose: scene.purpose,
      attentionTarget: scene.attentionTarget,
      reason: `Scene ${scene.sceneIndex} exists so the child can understand ${scene.educationalObjective.toLowerCase()}`,
    })),
  };
}

function buildProductionLessonPackage(context) {
  const timestamp = new Date().toISOString();
  const lessonPackageId = `${context.childId}_${context.skillId}_lesson_package_${Date.now()}`;
  const estimatedDurationSeconds = context.sceneBlueprints.reduce(
    (total, scene) => total + scene.estimatedDurationSeconds,
    0
  );

  return {
    lessonPackageId,
    contractType: LESSON_COMPOSER_CONTRACT_TYPE,
    contractVersion: LESSON_COMPOSER_CONTRACT_VERSION,
    producer: LESSON_COMPOSER_PRODUCER,
    childId: context.childId,
    skillId: context.skillId,
    graphVersion: context.graphVersion,
    lessonTitle: context.lessonGoal.lessonTitle,
    lessonGoal: context.lessonGoal.lessonGoal,
    learningOutcome: context.lessonGoal.learningOutcome,
    difficultyLevel: context.lessonGoal.difficultyLevel,
    estimatedDurationSeconds,
    sceneCount: context.sceneBlueprints.length,
    teachingMethod: context.lessonGoal.teachingMethod,
    learnerProfileSummary: context.lessonGoal.learnerProfileSummary,
    sensoryAdaptations: context.sensoryAdaptations.globalAdaptations,
    sceneBlueprints: context.sceneBlueprints,
    learnerParticipationPlan: context.learnerParticipationPlan,
    reinforcementSequence: context.reinforcementSequence.sequence,
    assessmentSequence: context.assessmentSequence.sequence,
    productionRequirements: buildProductionRequirements(context),
    explanation: buildExplanation(context, context.sceneBlueprints),
    createdAt: timestamp,
  };
}

module.exports = {
  buildProductionLessonPackage,
};
