"use strict";

const {
  EXPERIENCE_BRAIN_PRODUCER,
  SESSION_OUTCOME_CONTRACT_NAME,
  SESSION_OUTCOME_CONTRACT_VERSION,
} = require("./types");

function deriveAssessmentEvidence(session) {
  const scenePerformances = session.performanceBlueprint.scenePerformances || [];
  const learnerResponses = session.runtimeEvents.filter((event) => event.eventType === "learner_response").length;
  const noResponses = session.runtimeEvents.filter((event) => event.eventType === "no_response").length;
  const result = learnerResponses > noResponses ? "successful" : learnerResponses > 0 ? "partial" : "failed";
  const assessmentType = learnerResponses > noResponses ? "independent_assessment" : "partial_assessment";
  const targetSkillId =
    session.targetSkillId ||
    session.performanceBlueprint.explanation?.sourceReferences?.knowledgeGraphNodeIds?.[0] ||
    "brush_hair";

  return scenePerformances.slice(0, 1).map((scenePerformance) => ({
    skillId: targetSkillId,
    assessmentType,
    result,
  }));
}

function buildSessionOutcome(session, outcomeInput = {}) {
  const producedAt = new Date().toISOString();
  const completedAt = outcomeInput.completedAt || producedAt;
  const engagementSummary = session.lastEngagementEstimate || {
    level: "moderate",
    score: 0.5,
  };
  const frustrationSummary = session.lastFrustrationEstimate || {
    level: "none",
    score: 0,
  };
  const runtimeEvents = session.runtimeEvents.map((event) => event.eventId);
  const runtimeDecisions = session.runtimeDecisions.map((decision) => decision.decisionId);
  const startedAt = session.sessionState.startedAt;
  const durationSeconds = Math.max(0, Math.round((Date.parse(completedAt) - Date.parse(startedAt)) / 1000));
  const assessmentEvidence = outcomeInput.assessmentEvidence || session.assessmentEvidence || deriveAssessmentEvidence(session);
  const completionStatus = outcomeInput.completionStatus || (session.sessionState.state === "Completed" ? "completed" : "partial");

  return {
    contractName: SESSION_OUTCOME_CONTRACT_NAME,
    contractVersion: SESSION_OUTCOME_CONTRACT_VERSION,
    producedAt,
    producer: EXPERIENCE_BRAIN_PRODUCER,
    schemaStatus: "active",
    sessionOutcomeId: `${session.sessionId}_outcome_${Date.now()}`,
    sessionId: session.sessionId,
    childId: session.performanceBlueprint.childId,
    performanceBlueprintId: session.performanceBlueprint.performanceBlueprintId,
    lessonId: session.performanceBlueprint.lessonId,
    startedAt,
    completedAt,
    completionStatus,
    assessmentEvidence,
    engagementSummary,
    frustrationSummary,
    caregiverInterventions: session.caregiverInterventions || [],
    runtimeEvents,
    runtimeDecisions,
    reinforcementDelivered: session.reinforcementDelivered || [],
    explanation: {
      summary: `Session ${session.sessionId} ended with status ${completionStatus}.`,
      runtimeDecisionIds: runtimeDecisions,
      keyEvents: runtimeEvents,
    },
    lessonOutcomeSummary: {
      currentSceneId: session.sessionState.currentSceneId,
      completedSceneCount: session.sessionState.currentSceneIndex + (completionStatus === "completed" ? 1 : 0),
      finalState: session.sessionState.state,
    },
    engagement: {
      level: engagementSummary.level,
      score: engagementSummary.score,
    },
    timing: {
      startedAt,
      endedAt: completedAt,
      durationSeconds,
    },
  };
}

module.exports = {
  buildSessionOutcome,
};
