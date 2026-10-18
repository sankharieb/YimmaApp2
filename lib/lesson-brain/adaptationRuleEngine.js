"use strict";

const { ADAPTATION_TRIGGERS, ADAPTATION_RESPONSES } = require("./types");

function generateAdaptationRules(context) {
  const targetSkillId = context.objective.skillId;
  return [
    {
      ruleId: `${targetSkillId}_no_response`,
      triggerType: ADAPTATION_TRIGGERS.NO_RESPONSE,
      response: ADAPTATION_RESPONSES.INCREASE_SUPPORT,
      rationale: "If the learner does not respond, increase modeling and simplify the immediate demand.",
    },
    {
      ruleId: `${targetSkillId}_partial_success`,
      triggerType: ADAPTATION_TRIGGERS.PARTIAL_SUCCESS,
      response: ADAPTATION_RESPONSES.REPEAT,
      rationale: "If the learner completes part of the step, repeat only the incomplete portion and reinforce progress.",
    },
    {
      ruleId: `${targetSkillId}_frustration`,
      triggerType: ADAPTATION_TRIGGERS.FRUSTRATION,
      response: ADAPTATION_RESPONSES.PAUSE,
      rationale: "If frustration rises, pause and lower cognitive or sensory load before continuing.",
    },
    {
      ruleId: `${targetSkillId}_quick_success`,
      triggerType: ADAPTATION_TRIGGERS.QUICK_SUCCESS,
      response: ADAPTATION_RESPONSES.FADE_SUPPORT,
      rationale: "If the learner succeeds quickly, fade prompts and allow more independent practice.",
    },
    {
      ruleId: `${targetSkillId}_repeated_failure`,
      triggerType: ADAPTATION_TRIGGERS.REPEATED_FAILURE,
      response: ADAPTATION_RESPONSES.STOP_AND_REVIEW,
      rationale: "If repeated failure appears, stop the current step and review the closest prerequisite skill safely.",
    },
    {
      ruleId: `${targetSkillId}_caregiver_interruption`,
      triggerType: ADAPTATION_TRIGGERS.CAREGIVER_INTERRUPTION,
      response: ADAPTATION_RESPONSES.SHORTEN,
      rationale: "If caregiver interruption changes the session, shorten the lesson and preserve a clear completion routine.",
    },
  ];
}

module.exports = {
  generateAdaptationRules,
};
