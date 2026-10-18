"use strict";

const { SESSION_STATES } = require("./types");
const { assert } = require("./validation");

const VALID_TRANSITIONS = Object.freeze({
  [SESSION_STATES.IDLE]: [SESSION_STATES.PREPARING],
  [SESSION_STATES.PREPARING]: [SESSION_STATES.GREETING, SESSION_STATES.PAUSED, SESSION_STATES.ENDED],
  [SESSION_STATES.GREETING]: [SESSION_STATES.TEACHING, SESSION_STATES.PAUSED, SESSION_STATES.ENDED],
  [SESSION_STATES.TEACHING]: [
    SESSION_STATES.WAITING_FOR_LEARNER,
    SESSION_STATES.ASSESSING,
    SESSION_STATES.PAUSED,
    SESSION_STATES.RECOVERING,
    SESSION_STATES.COMPLETED,
    SESSION_STATES.ENDED,
  ],
  [SESSION_STATES.WAITING_FOR_LEARNER]: [
    SESSION_STATES.ASSESSING,
    SESSION_STATES.PAUSED,
    SESSION_STATES.RECOVERING,
    SESSION_STATES.ENDED,
  ],
  [SESSION_STATES.ASSESSING]: [
    SESSION_STATES.REINFORCING,
    SESSION_STATES.TRANSITIONING,
    SESSION_STATES.PAUSED,
    SESSION_STATES.RECOVERING,
    SESSION_STATES.COMPLETED,
    SESSION_STATES.ENDED,
  ],
  [SESSION_STATES.REINFORCING]: [
    SESSION_STATES.TRANSITIONING,
    SESSION_STATES.PAUSED,
    SESSION_STATES.COMPLETED,
    SESSION_STATES.ENDED,
  ],
  [SESSION_STATES.TRANSITIONING]: [
    SESSION_STATES.TEACHING,
    SESSION_STATES.PAUSED,
    SESSION_STATES.RECOVERING,
    SESSION_STATES.COMPLETED,
    SESSION_STATES.ENDED,
  ],
  [SESSION_STATES.PAUSED]: [
    SESSION_STATES.RECOVERING,
    SESSION_STATES.TEACHING,
    SESSION_STATES.TRANSITIONING,
    SESSION_STATES.ENDED,
  ],
  [SESSION_STATES.RECOVERING]: [
    SESSION_STATES.GREETING,
    SESSION_STATES.TEACHING,
    SESSION_STATES.TRANSITIONING,
    SESSION_STATES.PAUSED,
    SESSION_STATES.ENDED,
  ],
  [SESSION_STATES.COMPLETED]: [SESSION_STATES.ENDED],
  [SESSION_STATES.ENDED]: [],
});

function transitionSessionState(session, nextState, reason) {
  const allowed = VALID_TRANSITIONS[session.state] || [];
  assert(
    allowed.includes(nextState),
    `Invalid session state transition: ${session.state} -> ${nextState}`
  );
  const timestamp = new Date().toISOString();
  session.stateHistory.push({
    fromState: session.state,
    toState: nextState,
    reason,
    timestamp,
  });
  session.state = nextState;
  session.lastUpdatedAt = timestamp;
  return session;
}

function createInitialSessionState(sessionId, performanceBlueprint, policies, context = {}) {
  const timestamp = new Date().toISOString();
  const firstScene = performanceBlueprint.sceneOrder?.[0]?.sceneId || performanceBlueprint.scenePerformances?.[0]?.sceneId || null;
  return {
    sessionId,
    childId: performanceBlueprint.childId,
    performanceBlueprintId: performanceBlueprint.performanceBlueprintId,
    lessonId: performanceBlueprint.lessonId,
    performanceId: performanceBlueprint.performanceId,
    state: SESSION_STATES.PREPARING,
    currentSceneId: firstScene,
    currentAssessmentId: null,
    retryCount: 0,
    elapsedSeconds: 0,
    currentSceneIndex: 0,
    startedAt: timestamp,
    lastUpdatedAt: timestamp,
    stateHistory: [
      {
        fromState: SESSION_STATES.IDLE,
        toState: SESSION_STATES.PREPARING,
        reason: "Session created",
        timestamp,
      },
    ],
    sessionContext: {
      sessionId,
      childId: performanceBlueprint.childId,
      lessonId: performanceBlueprint.lessonId,
      performanceId: performanceBlueprint.performanceId,
      caregiverAvailable: context.caregiverAvailable !== false,
      therapistPresent: Boolean(context.therapistPresent),
      runtimeConstraints: context.runtimeConstraints || [],
    },
    policies,
  };
}

module.exports = {
  VALID_TRANSITIONS,
  createInitialSessionState,
  transitionSessionState,
};
