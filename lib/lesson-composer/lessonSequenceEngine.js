"use strict";

const { LESSON_STAGE_IDS } = require("./lessonComposerTypes");

function generateTeachingSequence() {
  return [
    {
      stageId: LESSON_STAGE_IDS.WELCOME,
      title: "Welcome and Predictability",
      purpose: "Prepare the child for a calm, predictable brush-hair lesson.",
      skillFocus: "brush_hair",
      attentionTarget: "yimma_and_mirror",
      expectedDurationSeconds: 6,
    },
    {
      stageId: LESSON_STAGE_IDS.IDENTIFY_BRUSH,
      title: "Identify the Brush",
      purpose: "Help the child notice the hairbrush as the important object.",
      skillFocus: "find_hairbrush",
      attentionTarget: "hairbrush",
      expectedDurationSeconds: 7,
    },
    {
      stageId: LESSON_STAGE_IDS.STARTING_POSITION,
      title: "Demonstrate the Starting Position",
      purpose: "Show that the brush starts at the top of the hair.",
      skillFocus: "brush_front",
      attentionTarget: "top_of_hair",
      expectedDurationSeconds: 8,
    },
    {
      stageId: LESSON_STAGE_IDS.MOTION,
      title: "Demonstrate the Motion",
      purpose: "Model the brush moving down slowly through the hair.",
      skillFocus: "brush_front",
      attentionTarget: "downward_brush_motion",
      expectedDurationSeconds: 9,
    },
    {
      stageId: LESSON_STAGE_IDS.PRACTICE,
      title: "Child Practice",
      purpose: "Support the child to try brushing downward with calm help.",
      skillFocus: "brush_left_side",
      attentionTarget: "child_brushing_action",
      expectedDurationSeconds: 10,
    },
    {
      stageId: LESSON_STAGE_IDS.REVIEW,
      title: "Reinforcement and Review",
      purpose: "Review the finished result, reinforce success, and close predictably.",
      skillFocus: "celebrate_completion",
      attentionTarget: "mirror_and_success",
      expectedDurationSeconds: 8,
    },
  ];
}

module.exports = {
  generateTeachingSequence,
};
