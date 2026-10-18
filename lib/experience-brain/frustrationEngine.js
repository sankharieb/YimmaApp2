"use strict";

const { FRUSTRATION_LEVELS } = require("./types");

function countEvents(events, eventType) {
  return events.filter((event) => event.eventType === eventType).length;
}

function estimateFrustration(session) {
  const events = session.runtimeEvents || [];
  const noResponses = countEvents(events, "no_response");
  const frustrationSignals = countEvents(events, "frustration_signal");
  const interruptions = countEvents(events, "interruption");
  const caregiverPauses = countEvents(events, "caregiver_pause");
  const providerFailures = countEvents(events, "provider_failure");
  const retries = session.sessionState.retryCount || 0;

  let score = 0;
  score += noResponses * 0.14;
  score += frustrationSignals * 0.28;
  score += interruptions * 0.08;
  score += caregiverPauses * 0.07;
  score += providerFailures * 0.1;
  score += retries * 0.09;
  score = Math.max(0, Math.min(1, score));

  let level = FRUSTRATION_LEVELS.NONE;
  if (score >= 0.8) {
    level = FRUSTRATION_LEVELS.CRITICAL;
  } else if (score >= 0.6) {
    level = FRUSTRATION_LEVELS.HIGH;
  } else if (score >= 0.35) {
    level = FRUSTRATION_LEVELS.MODERATE;
  } else if (score > 0.1) {
    level = FRUSTRATION_LEVELS.LOW;
  }

  return {
    sessionId: session.sessionId,
    level,
    score: Number(score.toFixed(4)),
    retries,
    noResponses,
    frustrationSignals,
    caregiverPauses,
    calculatedAt: new Date().toISOString(),
  };
}

module.exports = {
  estimateFrustration,
};
