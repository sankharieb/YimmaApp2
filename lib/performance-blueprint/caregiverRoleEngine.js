"use strict";

const { CAREGIVER_ROLES } = require("./types");

function defineCaregiverRole(scenePlan, context) {
  const purpose = `${scenePlan.purpose} ${scenePlan.learningObjective || ""}`.toLowerCase();
  const supportNeeds = context.developmentSnapshot.communicationProfile?.receptiveSupportNeeds || [];
  const preferredParticipation = context.lessonBlueprint.caregiverRole?.expectedParticipation || "medium";
  const primaryStrategy = context.lessonBlueprint.teachingStrategy?.primaryStrategyId || null;

  let role = CAREGIVER_ROLES.OBSERVE;
  let promptLevel = "minimal";
  let supportType = "observation";
  let instructions = ["Stay present and let Yimma lead the main instruction."];
  let reason = "Defaulted to observation so the learner can attempt the scene with low pressure.";

  if (purpose.includes("find") || purpose.includes("look")) {
    role = CAREGIVER_ROLES.WAIT;
    promptLevel = "pause_then_prompt";
    supportType = "wait_support";
    instructions = ["Wait quietly first, then offer a short verbal cue if needed."];
    reason = "This scene benefits from giving the learner time to visually locate the target object.";
  } else if (purpose.includes("celebrate") || purpose.includes("completion")) {
    role = CAREGIVER_ROLES.REINFORCE;
    promptLevel = "none";
    supportType = "reinforcement";
    instructions = ["Join the calm celebration and reinforce completion."];
    reason = "Completion scenes need shared reinforcement more than extra prompting.";
  } else if (preferredParticipation === "high" || supportNeeds.includes("prompt_fading")) {
    role = CAREGIVER_ROLES.MODEL;
    promptLevel = "modeled";
    supportType = "modeled_support";
    instructions = ["Model the step once if the learner becomes unsure, then fade back."];
    reason = "Higher caregiver participation and prompt fading signals favor a brief modeled support role.";
  } else if (primaryStrategy === "step_by_step_guidance") {
    role = CAREGIVER_ROLES.VERBAL_PROMPT;
    promptLevel = "short_verbal";
    supportType = "verbal_support";
    instructions = ["Use one short verbal prompt that matches Yimma's pacing if support is needed."];
    reason = "Step-by-step guidance pairs naturally with short caregiver verbal prompts.";
  }

  return {
    sceneId: scenePlan.sceneId,
    role,
    promptLevel,
    supportType,
    instructions,
    reason,
  };
}

module.exports = {
  defineCaregiverRole,
};
