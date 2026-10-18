"use strict";

function findAssessmentCriteria(context) {
  const plan = context.lessonBlueprint.assessmentPlan || {};
  return {
    successCriteria: plan.successCriteria || [],
    partialSuccessCriteria: plan.partialSuccessCriteria || [],
  };
}

function defineLearnerExpectation(scenePlan, context) {
  const purpose = `${scenePlan.purpose} ${scenePlan.learningObjective || ""}`.toLowerCase();
  const assessmentCriteria = findAssessmentCriteria(context);

  let expectedAction = context.lessonBlueprint.episodeBeatPlan
    ? [`Watch Yimma demonstrate: ${scenePlan.purpose.toLowerCase()}.`]
    : [`Attempt ${scenePlan.purpose.toLowerCase()} during the lesson.`];
  if (context.lessonBlueprint.episodeBeatPlan) {
    return {
      sceneId: scenePlan.sceneId,
      expectedAction,
      successCriteria: assessmentCriteria.successCriteria,
      partialSuccessCriteria: assessmentCriteria.partialSuccessCriteria,
      onScreenRequired: false,
      reason: `The learner observes Yimma's ${scenePlan.beatId.toLowerCase()} presentation beat; the child profile remains the lesson assignment identity.`,
    };
  }
  if (purpose.includes("find") || purpose.includes("look")) {
    expectedAction = ["Look toward or identify the target object when Yimma cues it."];
  } else if (purpose.includes("celebrate") || purpose.includes("completion")) {
    expectedAction = ["Participate in the calm completion routine."];
  } else if (purpose.includes("check")) {
    expectedAction = ["Look toward the mirror and check the finished result without holding or using a hairbrush."];
  } else if (purpose.includes("brush")) {
    expectedAction = [
      "Demonstrate the self-care step by holding the hairbrush and brushing your own hair while following Yimma's instruction.",
    ];
  }

  return {
    sceneId: scenePlan.sceneId,
    expectedAction,
    successCriteria: assessmentCriteria.successCriteria,
    partialSuccessCriteria: assessmentCriteria.partialSuccessCriteria,
    reason: `Learner expectation was derived from the scene purpose "${scenePlan.purpose}" and the lesson assessment criteria.`,
  };
}

module.exports = {
  defineLearnerExpectation,
};
