"use strict";

const { COGNITIVE_LOAD_LEVELS } = require("./types");

function clamp(value, min, max) {
  return Math.max(min, Math.min(max, value));
}

function deriveCapacityBand(context) {
  const preferredLessonLengthMinutes = context.developmentSnapshot.engagementProfile?.preferredLessonLengthMinutes || 6;
  const transitionTolerance = context.developmentSnapshot.engagementProfile?.transitionTolerance || "medium";
  const expressiveStyle = context.developmentSnapshot.communicationProfile?.expressiveStyle || [];
  const supports = context.developmentSnapshot.communicationProfile?.receptiveSupportNeeds || [];

  if (
    preferredLessonLengthMinutes <= 5 ||
    transitionTolerance === "low" ||
    expressiveStyle.includes("gestures_only") ||
    supports.length >= 3
  ) {
    return "low";
  }

  if (preferredLessonLengthMinutes >= 9 && transitionTolerance === "high") {
    return "high";
  }

  return "medium";
}

function buildCognitiveLoadProfile(capacityBand, context) {
  const frustrationIndicators = context.developmentSnapshot.engagementProfile?.frustrationIndicators || [];
  const supportNeedCount = (context.developmentSnapshot.communicationProfile?.receptiveSupportNeeds || []).length;

  if (capacityBand === "low") {
    return {
      languageComplexity: COGNITIVE_LOAD_LEVELS.LOW,
      visualDensity: COGNITIVE_LOAD_LEVELS.LOW,
      transitionCount: COGNITIVE_LOAD_LEVELS.LOW,
      promptComplexity: COGNITIVE_LOAD_LEVELS.LOW,
      rationale: "Lowered language and transition complexity to protect engagement.",
    };
  }

  if (capacityBand === "high" && frustrationIndicators.length === 0 && supportNeedCount <= 1) {
    return {
      languageComplexity: COGNITIVE_LOAD_LEVELS.MEDIUM,
      visualDensity: COGNITIVE_LOAD_LEVELS.MEDIUM,
      transitionCount: COGNITIVE_LOAD_LEVELS.MEDIUM,
      promptComplexity: COGNITIVE_LOAD_LEVELS.MEDIUM,
      rationale: "Learner can tolerate a fuller lesson structure without overload.",
    };
  }

  return {
    languageComplexity: COGNITIVE_LOAD_LEVELS.LOW,
    visualDensity: COGNITIVE_LOAD_LEVELS.MEDIUM,
    transitionCount: COGNITIVE_LOAD_LEVELS.LOW,
    promptComplexity: COGNITIVE_LOAD_LEVELS.LOW,
    rationale: "Balanced pacing keeps the lesson clear while still allowing practice variety.",
  };
}

function generateLessonStructure(context) {
  const subskills = context.knowledgeGraphService.getSubskills(context.objective.skillId);
  const capacityBand = deriveCapacityBand(context);
  const cognitiveLoadProfile = buildCognitiveLoadProfile(capacityBand, context);
  const defaultDuration =
    context.developmentSnapshot.engagementProfile?.preferredLessonLengthMinutes ||
    context.requestedDurationMinutes ||
    6;
  const estimatedDurationMinutes = clamp(
    context.requestedDurationMinutes || defaultDuration,
    3,
    context.sessionConstraints?.maxDurationMinutes || 12
  );
  const maxSteps = capacityBand === "low" ? 4 : capacityBand === "high" ? 7 : 5;
  const targetSteps = Math.min(maxSteps, Math.max(1, subskills.length || 1));
  const selectedSubskills = subskills.slice(0, targetSteps);
  const skillNodes = selectedSubskills.length > 0 ? selectedSubskills : [context.knowledgeGraphService.getSkill(context.objective.skillId)];

  const scenePlans = skillNodes.map((skillNode, index) => ({
    sceneId: `${context.objective.skillId}_scene_${index + 1}`,
    purpose: skillNode.displayName,
    learningObjective: `Practice ${skillNode.displayName.toLowerCase()} within the ${context.objective.skillId} lesson.`,
    skillId: skillNode.id,
    order: index + 1,
  }));

  const reviewMoments = [
    `Review the target object before practice begins for ${context.objective.skillId}.`,
    `Pause after scene ${Math.max(1, Math.ceil(scenePlans.length / 2))} to check regulation and understanding.`,
  ];

  const practiceOpportunities = scenePlans.map((scenePlan) => ({
    skillId: scenePlan.skillId,
    repetitions: capacityBand === "low" ? 1 : 2,
    rationale: `Repeat ${scenePlan.skillId} enough times to support retention without overload.`,
  }));

  return {
    estimatedDurationMinutes,
    maxSteps,
    stepCount: scenePlans.length,
    scenePlans,
    reviewMoments,
    practiceOpportunities,
    repetitionPlan: practiceOpportunities.map((entry) => `${entry.skillId}: ${entry.repetitions} supported repetition(s)`),
    cognitiveLoadProfile,
  };
}

module.exports = {
  generateLessonStructure,
};
