"use strict";

const { ENGAGEMENT_LEVELS } = require("./types");

function countEvents(events, eventType) {
  return events.filter((event) => event.eventType === eventType).length;
}

function estimateEngagement(session) {
  const events = session.runtimeEvents || [];
  const learnerResponses = countEvents(events, "learner_response");
  const noResponses = countEvents(events, "no_response");
  const mediaCompletions = countEvents(events, "media_complete");
  const explicitSignals = events.filter((event) => event.eventType === "engagement_signal");
  const sceneProgress = session.sessionState?.currentSceneIndex || 0;

  let score = 0.45;
  score += learnerResponses * 0.15;
  score += mediaCompletions * 0.05;
  score -= noResponses * 0.12;
  score += sceneProgress * 0.04;

  for (const signal of explicitSignals) {
    const level = String(signal.payload?.level || "").toLowerCase();
    if (level === "positive" || level === "high") {
      score += 0.08;
    } else if (level === "negative" || level === "low") {
      score -= 0.08;
    }
  }

  score = Math.max(0, Math.min(1, score));

  let level = ENGAGEMENT_LEVELS.MODERATE;
  if (score >= 0.85) {
    level = ENGAGEMENT_LEVELS.VERY_HIGH;
  } else if (score >= 0.68) {
    level = ENGAGEMENT_LEVELS.HIGH;
  } else if (score < 0.2) {
    level = ENGAGEMENT_LEVELS.VERY_LOW;
  } else if (score < 0.4) {
    level = ENGAGEMENT_LEVELS.LOW;
  }

  return {
    sessionId: session.sessionId,
    level,
    score: Number(score.toFixed(4)),
    learnerResponses,
    noResponses,
    interactionFrequency: learnerResponses + mediaCompletions,
    calculatedAt: new Date().toISOString(),
  };
}

module.exports = {
  estimateEngagement,
};
