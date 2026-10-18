"use strict";

const { WAIT_BEHAVIORS, YIMMA_EMOTION_INTENTS } = require("./types");

function chooseCharacterAction(scenePlan, context) {
  const actions = context.knowledgeGraphService.getCharacterActions(context.lessonBlueprint.targetSkillId);
  const purpose = `${scenePlan.purpose} ${scenePlan.learningObjective || ""}`.toLowerCase();

  if (context.lessonBlueprint.targetSkillId === "brush_hair" && purpose.includes("check")) {
    return actions.find((action) => action.id === "point_to_hairbrush") || actions[0];
  }
  if (purpose.includes("find") || purpose.includes("look")) {
    return actions.find((action) => action.id === "point_to_hairbrush") || actions[0];
  }
  if (purpose.includes("celebrate") || purpose.includes("completion")) {
    return actions.find((action) => action.id === "celebrate_success") || actions[actions.length - 1];
  }
  if (purpose.includes("brush") || purpose.includes("check")) {
    return actions.find((action) => action.id === "demonstrate_brushing_motion") || actions[0];
  }
  return actions[0] || null;
}

function defineYimmaIntent(scenePlan, context) {
  const actionNode = chooseCharacterAction(scenePlan, context);
  const purpose = `${scenePlan.purpose} ${scenePlan.learningObjective || ""}`.toLowerCase();
  const isBrushHairResultCheck =
    context.lessonBlueprint.targetSkillId === "brush_hair" && purpose.includes("check");

  let emotionIntent = YIMMA_EMOTION_INTENTS.FOCUSED;
  let speechIntent = "short_supportive_instruction";
  let waitBehavior = WAIT_BEHAVIORS.PAUSE_AND_OBSERVE;

  if (purpose.includes("celebrate") || purpose.includes("completion")) {
    emotionIntent = YIMMA_EMOTION_INTENTS.CELEBRATORY;
    speechIntent = "celebrate_completion";
    waitBehavior = WAIT_BEHAVIORS.CELEBRATE_AND_RELEASE;
  } else if (purpose.includes("find") || purpose.includes("look")) {
    emotionIntent = YIMMA_EMOTION_INTENTS.ENCOURAGING;
    speechIntent = "guide_visual_attention";
    waitBehavior = WAIT_BEHAVIORS.WAIT_FOR_INITIATION;
  } else if (purpose.includes("check")) {
    emotionIntent = YIMMA_EMOTION_INTENTS.SUPPORTIVE;
    speechIntent = "reflect_on_result";
    waitBehavior = WAIT_BEHAVIORS.HOLD_SUPPORTIVE_PAUSE;
  }

  const actionIntent = scenePlan.actionSemantic || (isBrushHairResultCheck
    ? "Direct Attention To Mirror"
    : context.lessonBlueprint.targetSkillId === "brush_hair" && purpose.includes("brush")
    ? "Coach Helper Brushing Motion"
    : actionNode?.displayName || "Support learner attention");
  const reason = isBrushHairResultCheck
    ? "The existing pointing capability was selected so Yimma directs attention to the mirror for the result check."
    : actionNode
    ? `${actionNode.id} was selected because it aligns with the scene purpose "${scenePlan.purpose}".`
    : `No specific character action node was available, so the scene uses a generic support intent for ${scenePlan.purpose}.`;

  return {
    actionIntent,
    action: actionIntent,
    yimmaBehaviorIds: actionNode ? [actionNode.id] : [],
    emotionIntent,
    emotion: emotionIntent,
    speechIntent,
    waitBehavior,
    reason,
  };
}

module.exports = {
  defineYimmaIntent,
};
