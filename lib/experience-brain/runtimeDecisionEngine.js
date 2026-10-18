"use strict";

const { RUNTIME_DECISION_TYPES, SESSION_STATES, FRUSTRATION_LEVELS, ENGAGEMENT_LEVELS } = require("./types");

function buildDecision(session, decisionType, reason, sourceEvents, confidence) {
  return {
    decisionId: `${session.sessionId}_decision_${Date.now()}`,
    sessionId: session.sessionId,
    decisionType,
    reason: Array.isArray(reason) ? reason : [reason],
    sourceEvents,
    confidence: Number(Math.max(0, Math.min(1, confidence)).toFixed(4)),
    timestamp: new Date().toISOString(),
  };
}

function evaluateRuntimeDecision(session, engagementEstimate, frustrationEstimate) {
  const lastEvent = session.runtimeEvents[session.runtimeEvents.length - 1] || null;
  const sourceEvents = lastEvent ? [lastEvent.eventId] : [];

  if (session.sessionState.state === SESSION_STATES.GREETING) {
    return buildDecision(session, RUNTIME_DECISION_TYPES.TRANSITION, "Greeting completed; start the first teaching scene.", sourceEvents, 0.92);
  }

  if (lastEvent?.eventType === "caregiver_pause") {
    return buildDecision(session, RUNTIME_DECISION_TYPES.PAUSE, "Caregiver requested a pause.", sourceEvents, 0.98);
  }

  if (lastEvent?.eventType === "caregiver_resume" || lastEvent?.eventType === "session_resume") {
    return buildDecision(session, RUNTIME_DECISION_TYPES.RECOVER, "Session can recover after the resume event.", sourceEvents, 0.87);
  }

  if (lastEvent?.eventType === "lesson_complete" || session.sessionState.state === SESSION_STATES.COMPLETED) {
    return buildDecision(session, RUNTIME_DECISION_TYPES.COMPLETE, "Completion conditions were reached.", sourceEvents, 0.96);
  }

  if (frustrationEstimate.level === FRUSTRATION_LEVELS.CRITICAL) {
    return buildDecision(session, RUNTIME_DECISION_TYPES.END_SESSION, "Frustration reached a critical level.", sourceEvents, 0.95);
  }

  if (frustrationEstimate.level === FRUSTRATION_LEVELS.HIGH || lastEvent?.eventType === "frustration_signal") {
    return buildDecision(session, RUNTIME_DECISION_TYPES.SIMPLIFY, "Frustration is high enough that the lesson should simplify.", sourceEvents, 0.84);
  }

  if (lastEvent?.eventType === "no_response" || lastEvent?.eventType === "timeout") {
    if (session.sessionState.retryCount >= session.policies.retryPolicy.maxRetriesPerScene) {
      return buildDecision(session, RUNTIME_DECISION_TYPES.CAREGIVER_ASSIST, "No response persisted past the retry limit.", sourceEvents, 0.82);
    }
    return buildDecision(session, RUNTIME_DECISION_TYPES.REPEAT, "No learner response yet; repeat or re-cue the current scene.", sourceEvents, 0.78);
  }

  if (lastEvent?.eventType === "learner_response") {
    if (
      engagementEstimate.level === ENGAGEMENT_LEVELS.HIGH ||
      engagementEstimate.level === ENGAGEMENT_LEVELS.VERY_HIGH
    ) {
      return buildDecision(session, RUNTIME_DECISION_TYPES.CELEBRATE, "Learner responded well; celebrate before transitioning.", sourceEvents, 0.88);
    }
    return buildDecision(session, RUNTIME_DECISION_TYPES.TRANSITION, "Learner response allows the lesson to move forward.", sourceEvents, 0.8);
  }

  if (lastEvent?.eventType === "interruption" || lastEvent?.eventType === "provider_failure") {
    return buildDecision(session, RUNTIME_DECISION_TYPES.RECOVER, "An interruption requires recovery handling.", sourceEvents, 0.85);
  }

  if (session.sessionState.state === SESSION_STATES.TEACHING) {
    return buildDecision(session, RUNTIME_DECISION_TYPES.WAIT, "Teaching scene is active; wait for learner response.", sourceEvents, 0.72);
  }

  if (session.sessionState.state === SESSION_STATES.WAITING_FOR_LEARNER) {
    return buildDecision(session, RUNTIME_DECISION_TYPES.WAIT, "Still within the learner wait window.", sourceEvents, 0.66);
  }

  return buildDecision(session, RUNTIME_DECISION_TYPES.TRANSITION, "Default runtime progression decision.", sourceEvents, 0.55);
}

module.exports = {
  evaluateRuntimeDecision,
};
