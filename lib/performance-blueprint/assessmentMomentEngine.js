"use strict";
const { getPresentationScenePlans } = require("../instructional-models/yimmaLedTeachingEpisode");

function defineAssessmentMoments(context) {
  const lessonAssessmentPlan = context.lessonBlueprint.assessmentPlan || {};
  const presentationScenes = getPresentationScenePlans(context.lessonBlueprint);
  const sceneCount = Math.max(1, presentationScenes.length);
  return (lessonAssessmentPlan.assessmentMoments || []).map((moment, index) => {
    const mappedScene = presentationScenes[
      Math.min(index, sceneCount - 1)
    ];
    return {
      id: `${context.lessonBlueprint.lessonId}_assessment_${index + 1}`,
      sceneId: mappedScene.sceneId,
      evidenceType: (moment.evidenceTypes || [])[0] || "prompted_success",
      recordableOutcomes: moment.recordableOutcomes || [],
      successEvidence: lessonAssessmentPlan.successCriteria || [],
      partialEvidence: lessonAssessmentPlan.partialSuccessCriteria || [],
      promptThresholdRule: "Record prompt level used if success was not independent.",
      purpose: moment.purpose,
    };
  });
}

module.exports = {
  defineAssessmentMoments,
};
