"use strict";

function buildScenePurpose(sceneSpec) {
  const sceneMap = {
    welcome_predictability: {
      educationalObjective: "Child understands the lesson is about brushing hair and feels safe starting.",
      environment: {
        templateId: "bathroom_mirror_counter",
        layout: "mirror, sink, and brush visible in a calm predictable arrangement",
      },
      emotionalTone: "calm and reassuring",
      transitionIn: "fade_in_from_previous_routine",
      transitionOut: "shift_attention_to_brush",
    },
    identify_brush: {
      educationalObjective: "Child notices which object is the hairbrush before any action begins.",
      environment: {
        templateId: "bathroom_mirror_counter",
        layout: "hairbrush visible on counter with mirror secondary",
      },
      emotionalTone: "curious and focused",
      transitionIn: "pause_and_look",
      transitionOut: "move_attention_to_hair_start_position",
    },
    demonstrate_starting_position: {
      educationalObjective: "Child sees that the brush touches the top of the hair first.",
      environment: {
        templateId: "bathroom_mirror_counter",
        layout: "top of hair clearly visible near mirror",
      },
      emotionalTone: "gentle and clear",
      transitionIn: "bring_brush_to_hair",
      transitionOut: "hold_for_processing",
    },
    demonstrate_brushing_motion: {
      educationalObjective: "Child sees one slow downward brush stroke from top to bottom.",
      environment: {
        templateId: "bathroom_mirror_counter",
        layout: "clear action path from top of hair downward",
      },
      emotionalTone: "steady and instructional",
      transitionIn: "start_motion_path",
      transitionOut: "invite_child_try",
    },
    child_practice: {
      educationalObjective: "Child participates in brushing downward with support fading as tolerated.",
      environment: {
        templateId: "bathroom_mirror_counter",
        layout: "child and brush visible with space for supported practice",
      },
      emotionalTone: "encouraging and patient",
      transitionIn: "offer_turn_to_child",
      transitionOut: "move_to_completion_check",
    },
    reinforcement_review: {
      educationalObjective: "Child experiences completion, calm praise, and mirror review.",
      environment: {
        templateId: "bathroom_mirror_counter",
        layout: "mirror check and success moment visible without clutter",
      },
      emotionalTone: "proud and calm",
      transitionIn: "settle_after_practice",
      transitionOut: "close_lesson_predictably",
    },
  };

  return sceneMap[sceneSpec.stageId];
}

module.exports = {
  buildScenePurpose,
};
