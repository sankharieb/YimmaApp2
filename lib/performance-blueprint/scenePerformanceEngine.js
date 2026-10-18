"use strict";

const {
  buildInstructorHelperDemonstration,
} = require("../instructional-models/instructorHelperDemonstration");
const { buildYimmaLedInstructionalDemonstration, getPresentationScenePlans } = require("../instructional-models/yimmaLedTeachingEpisode");

function generateScenePerformances(context) {
  const episode = context.lessonBlueprint.episodeBeatPlan || null;
  return getPresentationScenePlans(context.lessonBlueprint).map((scenePlan) => {
    const yimmaIntent = context.defineYimmaIntent(scenePlan, context);
    const caregiverIntent = context.defineCaregiverRole(scenePlan, context);
    const learnerExpectation = context.defineLearnerExpectation(scenePlan, context);
    const timingEntry =
      context.timingPlan.perSceneTiming.find((entry) => entry.sceneId === scenePlan.sceneId) || {
        estimatedDurationSeconds: context.timingPlan.estimatedSceneDuration,
        waitTimeSeconds: context.timingPlan.waitTime,
        transitionDelaySeconds: context.timingPlan.transitionTiming,
        repeatLimit: context.timingPlan.repeatLimit,
      };
    const transition =
      context.transitionPlan.transitions.find((entry) => entry.sceneId === scenePlan.sceneId) || {
        onSuccess: "move_to_completion",
        onPartial: `repeat_or_support:${scenePlan.sceneId}`,
        onNoResponse: `fallback:no_response:${scenePlan.sceneId}`,
        onFrustration: `fallback:frustration:${scenePlan.sceneId}`,
      };
    const assessmentMoments = context.assessmentMoments.filter((moment) => moment.sceneId === scenePlan.sceneId);
    const instructionalDemonstration = episode
      ? buildYimmaLedInstructionalDemonstration(episode, scenePlan)
      : buildInstructorHelperDemonstration({ targetSkillId: context.lessonBlueprint.targetSkillId, purpose: scenePlan.purpose });

    return {
      sceneId: scenePlan.sceneId,
      beatId: scenePlan.beatId || null,
      purpose: scenePlan.purpose,
      learningObjective: scenePlan.learningObjective,
      educationalIntent: `Teach ${scenePlan.learningObjective.toLowerCase()} in a clear, low-pressure way.`,
      yimmaIntent,
      yimmaBehaviorIds: yimmaIntent.yimmaBehaviorIds,
      caregiverIntent,
      caregiverBehavior: caregiverIntent.instructions,
      learnerExpectation,
      instructionalDemonstration,
      transition,
      transitionOut: transition.onSuccess,
      timing: {
        estimatedDuration: timingEntry.estimatedDurationSeconds,
        waitTime: timingEntry.waitTimeSeconds,
        repeatLimit: timingEntry.repeatLimit,
        transitionTiming: timingEntry.transitionDelaySeconds,
      },
      assessment: {
        evidenceType: assessmentMoments[0]?.evidenceType || "prompted_success",
        recordableOutcomes: assessmentMoments.flatMap((moment) => moment.recordableOutcomes),
        assessmentMomentIds: assessmentMoments.map((moment) => moment.id),
      },
      assessmentOpportunityIds: assessmentMoments.map((moment) => moment.id),
    };
  });
}

module.exports = {
  generateScenePerformances,
};
