"use strict";

const { SESSION_STATES } = require("./types");

function buildRecoveryPlan(session, reason) {
  const normalizedReason = String(reason || "unknown").toLowerCase();
  let recoveryState = SESSION_STATES.RECOVERING;
  let targetState = [SESSION_STATES.TEACHING, SESSION_STATES.TRANSITIONING].includes(session.prePauseState)
    ? session.prePauseState
    : SESSION_STATES.TEACHING;
  let instructions = ["Preserve the current scene and restore calmly."];

  if (normalizedReason.includes("phone") || normalizedReason.includes("background") || normalizedReason.includes("sleep")) {
    instructions = [
      "Resume at the same scene boundary.",
      "Repeat a short orientation cue before re-entering active teaching.",
    ];
  } else if (normalizedReason.includes("internet") || normalizedReason.includes("provider")) {
    instructions = [
      "Restore the session without replaying already completed scenes.",
      "Skip provider-dependent waiting and continue from the last stable step.",
    ];
  } else if (normalizedReason.includes("restart")) {
    targetState = SESSION_STATES.TEACHING;
    instructions = [
      "Restore saved progress from disk.",
      "Replay a short orientation cue so the learner can re-enter safely.",
    ];
  }

  return {
    sessionId: session.sessionId,
    recoveryState,
    targetState,
    instructions,
    reason: `Recovery plan created for ${reason || "runtime interruption"}.`,
  };
}

module.exports = {
  buildRecoveryPlan,
};
