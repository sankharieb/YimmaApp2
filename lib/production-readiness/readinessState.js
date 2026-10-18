"use strict";

const READINESS_STATUSES = Object.freeze(["BLOCKED", "LESSON_LOGIC_READY", "MEDIA_INPUT_READY", "ANIMATION_EXECUTION_READY"]);
const NEXT_STEPS = Object.freeze(["RESOLVE_LESSON_LOGIC_BLOCKERS", "RESOLVE_MEDIA_INPUT_BLOCKERS", "CREATE_AND_APPROVE_PRODUCTION_FRAMES", "READY_FOR_ANIMATION_EXECUTION"]);

function deriveReadinessState({ lessonLogicReady, mediaInputReady, animationExecutionEligible }) {
  if (!lessonLogicReady) return { readinessStatus: "BLOCKED", nextStep: "RESOLVE_LESSON_LOGIC_BLOCKERS" };
  if (!mediaInputReady) return { readinessStatus: "LESSON_LOGIC_READY", nextStep: "RESOLVE_MEDIA_INPUT_BLOCKERS" };
  if (!animationExecutionEligible) return { readinessStatus: "MEDIA_INPUT_READY", nextStep: "CREATE_AND_APPROVE_PRODUCTION_FRAMES" };
  return { readinessStatus: "ANIMATION_EXECUTION_READY", nextStep: "READY_FOR_ANIMATION_EXECUTION" };
}

module.exports = { READINESS_STATUSES, NEXT_STEPS, deriveReadinessState };
