"use strict";

function generateAssessmentSequence(sequence) {
  const byScene = {};
  const items = [];

  for (const scene of sequence) {
    const assessment =
      scene.stageId === "identify_brush"
        ? {
            assessmentType: "object_identification",
            evidenceType: "prompted_or_independent_success",
            observableCheck: "Did the child look toward or indicate the hairbrush?",
            successCriteria: ["child notices hairbrush", "child remains available for next step"],
          }
        : scene.stageId === "child_practice"
          ? {
              assessmentType: "guided_motor_practice",
              evidenceType: "independent_prompted_or_partial_success",
              observableCheck: "Did the child attempt the downward brushing motion?",
              successCriteria: ["brush reaches hair", "motion goes down", "support level is recorded"],
            }
          : scene.stageId === "reinforcement_review"
            ? {
                assessmentType: "lesson_completion_review",
                evidenceType: "completion_observation",
                observableCheck: "Did the child participate in calm review and completion?",
                successCriteria: ["looks at mirror", "accepts completion cue", "ends regulated"],
              }
            : {
                assessmentType: "attention_readiness",
                evidenceType: "engagement_signal",
                observableCheck: "Did the child stay engaged enough to continue?",
                successCriteria: ["orients to scene target", "stays regulated"],
              };

    byScene[scene.stageId] = assessment;
    items.push({
      sceneId: scene.stageId,
      ...assessment,
    });
  }

  return {
    sequence: items,
    byScene,
  };
}

module.exports = {
  generateAssessmentSequence,
};
