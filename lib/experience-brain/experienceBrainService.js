"use strict";

const fs = require("fs");
const path = require("path");
const { createKnowledgeGraphService } = require("../knowledge-graph/knowledgeGraphService");
const { buildRuntimePolicies } = require("./runtimePolicyEngine");
const { createInitialSessionState, transitionSessionState } = require("./sessionStateMachine");
const { createRuntimeEvent, appendRuntimeEvent } = require("./runtimeEventEngine");
const { evaluateRuntimeDecision: evaluateRuntimeDecisionEngine } = require("./runtimeDecisionEngine");
const { estimateEngagement: estimateEngagementEngine } = require("./engagementEngine");
const { estimateFrustration: estimateFrustrationEngine } = require("./frustrationEngine");
const { requestCaregiverAction } = require("./caregiverCoordinationEngine");
const { buildRecoveryPlan } = require("./recoveryEngine");
const { buildSessionOutcome } = require("./sessionOutcomeGenerator");
const {
  clone,
  validateExperienceBrainOptions,
  validateExperienceDependencies,
  validateSessionState,
  validateRuntimeDecision,
  validateSessionOutcome,
} = require("./validation");
const { SESSION_STATES, RUNTIME_DECISION_TYPES } = require("./types");

function ensureDir(dirPath) {
  fs.mkdirSync(dirPath, { recursive: true });
}

function readJson(filePath, fallback) {
  if (!fs.existsSync(filePath)) {
    return clone(fallback);
  }
  return JSON.parse(fs.readFileSync(filePath, "utf8"));
}

function writeJson(filePath, value) {
  ensureDir(path.dirname(filePath));
  fs.writeFileSync(filePath, `${JSON.stringify(value, null, 2)}\n`);
}

function createExperienceBrainService(options = {}) {
  const dataRoot = path.resolve(options.dataRoot || path.join(process.cwd(), "data", "experience-brain"));
  const sessionsRoot = path.join(dataRoot, "sessions");
  const outcomesRoot = path.join(dataRoot, "outcomes");
  ensureDir(sessionsRoot);
  ensureDir(outcomesRoot);

  const knowledgeGraphService = options.knowledgeGraphService || createKnowledgeGraphService();

  function getSessionPath(sessionId) {
    return path.join(sessionsRoot, `${sessionId}.json`);
  }

  function getOutcomePath(sessionId) {
    return path.join(outcomesRoot, `${sessionId}.json`);
  }

  function saveSession(session) {
    writeJson(getSessionPath(session.sessionId), session);
  }

  function loadSession(sessionId) {
    const session = readJson(getSessionPath(sessionId), null);
    if (!session) {
      throw new Error(`Session not found: ${sessionId}`);
    }
    return session;
  }

  function saveOutcome(outcome) {
    writeJson(getOutcomePath(outcome.sessionId), outcome);
  }

  function createSessionRecord(performanceBlueprint, developmentSnapshot, normalizedOptions) {
    const policies = buildRuntimePolicies(normalizedOptions.runtimePolicies || {});
    const sessionId = normalizedOptions.sessionId || `${performanceBlueprint.childId}_session_${Date.now()}`;
    const sessionState = createInitialSessionState(
      sessionId,
      performanceBlueprint,
      policies,
      normalizedOptions.sessionContext || {}
    );
    return {
      sessionId,
      targetSkillId:
        performanceBlueprint.explanation?.sourceReferences?.knowledgeGraphNodeIds?.[0] || "brush_hair",
      performanceBlueprint,
      developmentSnapshot,
      sessionState,
      runtimeEvents: [],
      runtimeDecisions: [],
      caregiverInterventions: [],
      reinforcementDelivered: [],
      assessmentEvidence: [],
      lastEngagementEstimate: null,
      lastFrustrationEstimate: null,
      policies,
      prePauseState: null,
      createdAt: sessionState.startedAt,
      lastUpdatedAt: sessionState.lastUpdatedAt,
    };
  }

  function appendDecision(session, decision) {
    const validated = validateRuntimeDecision(decision);
    session.runtimeDecisions.push(validated);
    session.lastUpdatedAt = validated.timestamp;
    return validated;
  }

  function applyDecisionToSession(session, decision) {
    if (decision.decisionType === RUNTIME_DECISION_TYPES.WAIT) {
      if (session.sessionState.state === SESSION_STATES.TEACHING) {
        transitionSessionState(session.sessionState, SESSION_STATES.WAITING_FOR_LEARNER, "Waiting for learner response");
      }
      return;
    }

    if (decision.decisionType === RUNTIME_DECISION_TYPES.REPEAT) {
      session.sessionState.retryCount += 1;
      if (session.sessionState.state !== SESSION_STATES.WAITING_FOR_LEARNER) {
        transitionSessionState(session.sessionState, SESSION_STATES.WAITING_FOR_LEARNER, "Repeating current learner opportunity");
      }
      return;
    }

    if (decision.decisionType === RUNTIME_DECISION_TYPES.SIMPLIFY) {
      if (![SESSION_STATES.ASSESSING, SESSION_STATES.RECOVERING].includes(session.sessionState.state)) {
        transitionSessionState(session.sessionState, SESSION_STATES.ASSESSING, "Simplifying after elevated frustration");
      }
      return;
    }

    if (decision.decisionType === RUNTIME_DECISION_TYPES.CELEBRATE) {
      if (session.sessionState.state !== SESSION_STATES.REINFORCING) {
        transitionSessionState(session.sessionState, SESSION_STATES.REINFORCING, "Celebrating learner success");
      }
      session.reinforcementDelivered.push("celebration_reinforcement");
      return;
    }

    if (decision.decisionType === RUNTIME_DECISION_TYPES.TRANSITION) {
      if (session.sessionState.state !== SESSION_STATES.TRANSITIONING) {
        transitionSessionState(session.sessionState, SESSION_STATES.TRANSITIONING, "Transitioning to the next lesson moment");
      }
      const nextIndex = Math.min(
        session.performanceBlueprint.scenePerformances.length - 1,
        session.sessionState.currentSceneIndex + 1
      );
      session.sessionState.currentSceneIndex = nextIndex;
      session.sessionState.currentSceneId = session.performanceBlueprint.scenePerformances[nextIndex]?.sceneId || session.sessionState.currentSceneId;
      if (nextIndex >= session.performanceBlueprint.scenePerformances.length - 1) {
        transitionSessionState(session.sessionState, SESSION_STATES.COMPLETED, "Reached final scene transition");
      } else {
        transitionSessionState(session.sessionState, SESSION_STATES.TEACHING, "Enter next teaching scene");
      }
      return;
    }

    if (decision.decisionType === RUNTIME_DECISION_TYPES.CAREGIVER_ASSIST) {
      const action = requestCaregiverAction(
        session,
        decision.reason[0],
        session.lastEngagementEstimate,
        session.lastFrustrationEstimate
      );
      session.caregiverInterventions.push(action);
      if (session.sessionState.state !== SESSION_STATES.PAUSED) {
        transitionSessionState(session.sessionState, SESSION_STATES.PAUSED, "Pause for caregiver assistance");
      }
      session.prePauseState = SESSION_STATES.TEACHING;
      return;
    }

    if (decision.decisionType === RUNTIME_DECISION_TYPES.PAUSE) {
      session.prePauseState = session.sessionState.state;
      if (session.sessionState.state !== SESSION_STATES.PAUSED) {
        transitionSessionState(session.sessionState, SESSION_STATES.PAUSED, "Pause decision issued");
      }
      return;
    }

    if (decision.decisionType === RUNTIME_DECISION_TYPES.RECOVER) {
      const recoveryPlan = buildRecoveryPlan(session, decision.reason[0]);
      session.recoveryPlan = recoveryPlan;
      if (session.sessionState.state !== SESSION_STATES.RECOVERING) {
        transitionSessionState(session.sessionState, SESSION_STATES.RECOVERING, "Begin recovery flow");
      }
      if (recoveryPlan.targetState !== SESSION_STATES.RECOVERING) {
        transitionSessionState(session.sessionState, recoveryPlan.targetState, "Recovery returned the session to an active state");
      }
      return;
    }

    if (decision.decisionType === RUNTIME_DECISION_TYPES.COMPLETE) {
      if (session.sessionState.state !== SESSION_STATES.COMPLETED) {
        transitionSessionState(session.sessionState, SESSION_STATES.COMPLETED, "Completion decision issued");
      }
      return;
    }

    if (decision.decisionType === RUNTIME_DECISION_TYPES.END_SESSION) {
      if (session.sessionState.state !== SESSION_STATES.ENDED) {
        if (session.sessionState.state === SESSION_STATES.COMPLETED) {
          transitionSessionState(session.sessionState, SESSION_STATES.ENDED, "Ending a completed session");
        } else {
          transitionSessionState(session.sessionState, SESSION_STATES.ENDED, "Ending session for safety or runtime reasons");
        }
      }
    }
  }

  function startSession(performanceBlueprint, developmentSnapshot, options = {}) {
    const normalizedOptions = validateExperienceBrainOptions(options);
    const validated = validateExperienceDependencies({
      performanceBlueprint,
      developmentSnapshot,
      knowledgeGraphService,
    });
    const session = createSessionRecord(
      validated.performanceBlueprint,
      validated.developmentSnapshot,
      normalizedOptions
    );
    transitionSessionState(session.sessionState, SESSION_STATES.GREETING, "Runtime preparation completed");
    saveSession(session);
    return clone(session);
  }

  function pauseSession(sessionId, reason) {
    const session = loadSession(sessionId);
    validateSessionState(session.sessionState);
    session.prePauseState = session.sessionState.state;
    transitionSessionState(session.sessionState, SESSION_STATES.PAUSED, reason || "Pause requested");
    saveSession(session);
    return clone(session);
  }

  function resumeSession(sessionId, options = {}) {
    const session = loadSession(sessionId);
    validateSessionState(session.sessionState);
    const normalizedOptions = validateExperienceBrainOptions(options);
    const recoveryPlan = buildRecoveryPlan(session, normalizedOptions.reason || "lesson resume");
    transitionSessionState(session.sessionState, SESSION_STATES.RECOVERING, "Resume requested");
    transitionSessionState(session.sessionState, recoveryPlan.targetState, "Resume completed");
    saveSession(session);
    return clone(session);
  }

  function processRuntimeEvent(sessionId, eventInput) {
    const session = loadSession(sessionId);
    validateSessionState(session.sessionState);
    const event = createRuntimeEvent(sessionId, eventInput);
    appendRuntimeEvent(session, event, session.policies);
    saveSession(session);
    return clone(event);
  }

  function estimateEngagement(sessionId) {
    const session = loadSession(sessionId);
    const estimate = estimateEngagementEngine(session);
    session.lastEngagementEstimate = estimate;
    saveSession(session);
    return clone(estimate);
  }

  function estimateFrustration(sessionId) {
    const session = loadSession(sessionId);
    const estimate = estimateFrustrationEngine(session);
    session.lastFrustrationEstimate = estimate;
    saveSession(session);
    return clone(estimate);
  }

  function evaluateRuntimeDecision(sessionId) {
    const session = loadSession(sessionId);
    validateSessionState(session.sessionState);
    const engagementEstimate = session.lastEngagementEstimate || estimateEngagementEngine(session);
    const frustrationEstimate = session.lastFrustrationEstimate || estimateFrustrationEngine(session);
    session.lastEngagementEstimate = engagementEstimate;
    session.lastFrustrationEstimate = frustrationEstimate;
    const decision = evaluateRuntimeDecisionEngine(session, engagementEstimate, frustrationEstimate);
    appendDecision(session, decision);
    applyDecisionToSession(session, decision);
    saveSession(session);
    return clone(decision);
  }

  function determineNextAction(sessionId) {
    return evaluateRuntimeDecision(sessionId);
  }

  function requestCaregiverSupport(sessionId, reason) {
    const session = loadSession(sessionId);
    const engagementEstimate = session.lastEngagementEstimate || estimateEngagementEngine(session);
    const frustrationEstimate = session.lastFrustrationEstimate || estimateFrustrationEngine(session);
    const intervention = requestCaregiverAction(session, reason, engagementEstimate, frustrationEstimate);
    session.caregiverInterventions.push(intervention);
    saveSession(session);
    return clone(intervention);
  }

  function completeSession(sessionId, outcomeInput = {}) {
    const session = loadSession(sessionId);
    if (session.sessionState.state !== SESSION_STATES.COMPLETED) {
      transitionSessionState(session.sessionState, SESSION_STATES.COMPLETED, "Session marked complete");
    }
    transitionSessionState(session.sessionState, SESSION_STATES.ENDED, "Session closed for outcome generation");
    const outcome = buildSessionOutcome(session, outcomeInput);
    const validatedOutcome = validateSessionOutcome(outcome, knowledgeGraphService);
    saveOutcome(validatedOutcome);
    saveSession(session);
    return clone(validatedOutcome);
  }

  function generateSessionOutcome(sessionId) {
    const session = loadSession(sessionId);
    const outcome = buildSessionOutcome(session);
    const validatedOutcome = validateSessionOutcome(outcome, knowledgeGraphService);
    saveOutcome(validatedOutcome);
    return clone(validatedOutcome);
  }

  function explainRuntimeDecision(sessionId, decisionId) {
    const session = loadSession(sessionId);
    const decision = session.runtimeDecisions.find((entry) => entry.decisionId === decisionId);
    if (!decision) {
      throw new Error(`Runtime decision not found: ${decisionId}`);
    }
    return {
      sessionId,
      decisionId,
      explanation: decision.reason,
      sourceReferences: {
        developmentSnapshotFields: ["communicationProfile", "sensoryProfile", "engagementProfile"],
        lessonBlueprintFields: [],
        performanceBlueprintFields: ["scenePerformances", "transitionPlan", "fallbackPaths"],
        runtimeEventIds: decision.sourceEvents,
        policyIds: Object.keys(session.policies),
      },
    };
  }

  return {
    startSession,
    pauseSession,
    resumeSession,
    processRuntimeEvent,
    evaluateRuntimeDecision,
    estimateEngagement,
    estimateFrustration,
    determineNextAction,
    requestCaregiverSupport,
    completeSession,
    generateSessionOutcome,
    explainRuntimeDecision,
    _internal: {
      knowledgeGraphService,
      dataRoot,
      sessionsRoot,
      outcomesRoot,
      loadSession,
    },
  };
}

module.exports = {
  createExperienceBrainService,
};
