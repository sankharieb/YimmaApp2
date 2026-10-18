"use strict";

function createMissionScheduler(options = {}) {
  const missionQueue = options.missionQueue;
  if (!missionQueue) {
    throw new Error("missionQueue is required");
  }

  function pollQueue(now = new Date()) {
    if (missionQueue.isPaused()) {
      return null;
    }
    return missionQueue.dequeueNext(now);
  }

  function dispatchNext(handler, now = new Date()) {
    const next = pollQueue(now);
    if (!next) {
      return null;
    }
    if (typeof handler !== "function") {
      return next;
    }
    return handler(next);
  }

  function scheduleRetry(missionId, retryAt, priority = 0, retryReason = null) {
    return missionQueue.enqueueMission(missionId, {
      priority,
      queueType: "retry",
      availableAt: retryAt,
      retryReason,
    });
  }

  function pause() {
    missionQueue.pauseQueue();
  }

  function resume() {
    missionQueue.resumeQueue();
  }

  return {
    pollQueue,
    dispatchNext,
    scheduleRetry,
    pause,
    resume,
  };
}

module.exports = {
  createMissionScheduler,
};
