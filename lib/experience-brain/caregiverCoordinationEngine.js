"use strict";

const { CAREGIVER_ACTIONS, FRUSTRATION_LEVELS, ENGAGEMENT_LEVELS } = require("./types");

function requestCaregiverAction(session, reason, engagementEstimate, frustrationEstimate) {
  let action = CAREGIVER_ACTIONS.OBSERVE;
  let rationale = reason ? [reason] : [];

  if (frustrationEstimate.level === FRUSTRATION_LEVELS.CRITICAL) {
    action = CAREGIVER_ACTIONS.TERMINATE_SESSION;
    rationale.push("Frustration is critical, so caregiver termination support is safest.");
  } else if (frustrationEstimate.level === FRUSTRATION_LEVELS.HIGH) {
    action = CAREGIVER_ACTIONS.PHYSICAL_SUPPORT;
    rationale.push("High frustration calls for close caregiver support and regulation help.");
  } else if (engagementEstimate.level === ENGAGEMENT_LEVELS.VERY_LOW || engagementEstimate.level === ENGAGEMENT_LEVELS.LOW) {
    action = CAREGIVER_ACTIONS.VERBAL_PROMPT;
    rationale.push("Low engagement suggests a short caregiver verbal prompt may help re-enter the lesson.");
  } else if (reason && reason.toLowerCase().includes("celebrate")) {
    action = CAREGIVER_ACTIONS.PRAISE;
    rationale.push("Caregiver praise helps reinforce meaningful success.");
  } else {
    action = CAREGIVER_ACTIONS.WAIT;
    rationale.push("The learner can likely continue with brief caregiver waiting support.");
  }

  return {
    sessionId: session.sessionId,
    caregiverAction: action,
    reason: rationale,
    requestedAt: new Date().toISOString(),
  };
}

module.exports = {
  requestCaregiverAction,
};
