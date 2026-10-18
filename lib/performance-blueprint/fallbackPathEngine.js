"use strict";

const { FALLBACK_ACTIONS, FALLBACK_TRIGGERS } = require("./types");

function defineFallbackPaths(context) {
  const sceneId = context.currentSceneId || null;
  const prefix = sceneId || context.lessonBlueprint.targetSkillId;
  return [
    {
      id: `${prefix}_no_response`,
      sceneId,
      trigger: FALLBACK_TRIGGERS.NO_RESPONSE,
      fallbackAction: FALLBACK_ACTIONS.ADD_PROMPT,
      rationale: "If the learner does not respond, add a simple prompt before increasing demand.",
    },
    {
      id: `${prefix}_partial_success`,
      sceneId,
      trigger: FALLBACK_TRIGGERS.PARTIAL_SUCCESS,
      fallbackAction: FALLBACK_ACTIONS.REPEAT,
      rationale: "If the learner completes part of the step, repeat only the incomplete portion.",
    },
    {
      id: `${prefix}_refusal`,
      sceneId,
      trigger: FALLBACK_TRIGGERS.REFUSAL,
      fallbackAction: FALLBACK_ACTIONS.PAUSE,
      rationale: "If the learner refuses, pause and protect regulation before deciding whether to continue.",
    },
    {
      id: `${prefix}_frustration`,
      sceneId,
      trigger: FALLBACK_TRIGGERS.FRUSTRATION,
      fallbackAction: FALLBACK_ACTIONS.SIMPLIFY,
      rationale: "If frustration appears, simplify the scene demand immediately.",
    },
    {
      id: `${prefix}_caregiver_interruption`,
      sceneId,
      trigger: FALLBACK_TRIGGERS.CAREGIVER_INTERRUPTION,
      fallbackAction: FALLBACK_ACTIONS.SKIP_TO_COMPLETION,
      rationale: "If caregiver interruption changes the session, move to a calm completion path.",
    },
    {
      id: `${prefix}_quick_success`,
      sceneId,
      trigger: FALLBACK_TRIGGERS.QUICK_SUCCESS,
      fallbackAction: FALLBACK_ACTIONS.FADE_SUPPORT,
      rationale: "If the learner succeeds quickly, fade support and allow more independence.",
    },
    {
      id: `${prefix}_repeated_failure`,
      sceneId,
      trigger: FALLBACK_TRIGGERS.REPEATED_FAILURE,
      fallbackAction: FALLBACK_ACTIONS.REVIEW_PREREQUISITE,
      rationale: "If repeated failure appears, review the closest prerequisite before returning.",
    },
  ];
}

module.exports = {
  defineFallbackPaths,
};
