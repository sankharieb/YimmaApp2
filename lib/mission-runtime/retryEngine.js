"use strict";

const { validateRetryReason, assertPlainObject } = require("./validation");
const { RETRY_REASONS } = require("./types");

function createRetryEngine(options = {}) {
  const maxRetryCount = Number.isInteger(options.maxRetryCount) ? options.maxRetryCount : 2;
  const retryDelayMs = Number.isInteger(options.retryDelayMs) ? options.retryDelayMs : 1000;

  function planRetry(mission, reason, details = {}) {
    assertPlainObject(mission, "mission");
    validateRetryReason(reason);
    const nextRetryCount = mission.retryCount + 1;
    return {
      allowed: nextRetryCount <= maxRetryCount,
      retryCount: nextRetryCount,
      maxRetryCount,
      reason,
      escalate: nextRetryCount > maxRetryCount,
      retryAt: new Date(Date.now() + retryDelayMs).toISOString(),
      details,
    };
  }

  return {
    planRetry,
    maxRetryCount,
    retryDelayMs,
    RETRY_REASONS,
  };
}

module.exports = {
  createRetryEngine,
};
