"use strict";

function buildRuntimePolicies(overrides = {}) {
  const defaults = {
    timeoutPolicy: {
      waitForLearnerSeconds: 8,
      staleEventWindowSeconds: 0,
      maxIdleSeconds: 30,
    },
    retryPolicy: {
      maxRetriesPerScene: 2,
      repeatBeforeSimplify: 1,
    },
    celebrationPolicy: {
      celebrateOnIndependentSuccess: true,
      celebrateOnPromptedSuccess: true,
      celebrationIntensity: "calm",
    },
    pausePolicy: {
      allowAutomaticPause: true,
      preserveSceneProgress: true,
    },
    resumePolicy: {
      resumeToPreviousState: true,
      repeatOrientationAfterLongPause: true,
    },
    transitionPolicy: {
      transitionDelaySeconds: 2,
      allowSkipOnQuickSuccess: false,
    },
    interruptionPolicy: {
      pauseOnInterruption: true,
      recoverToSceneBoundary: true,
    },
    caregiverAssistPolicy: {
      requestAfterNoResponseCount: 2,
      requestOnHighFrustration: true,
    },
  };

  return {
    ...defaults,
    ...overrides,
    timeoutPolicy: { ...defaults.timeoutPolicy, ...(overrides.timeoutPolicy || {}) },
    retryPolicy: { ...defaults.retryPolicy, ...(overrides.retryPolicy || {}) },
    celebrationPolicy: { ...defaults.celebrationPolicy, ...(overrides.celebrationPolicy || {}) },
    pausePolicy: { ...defaults.pausePolicy, ...(overrides.pausePolicy || {}) },
    resumePolicy: { ...defaults.resumePolicy, ...(overrides.resumePolicy || {}) },
    transitionPolicy: { ...defaults.transitionPolicy, ...(overrides.transitionPolicy || {}) },
    interruptionPolicy: { ...defaults.interruptionPolicy, ...(overrides.interruptionPolicy || {}) },
    caregiverAssistPolicy: { ...defaults.caregiverAssistPolicy, ...(overrides.caregiverAssistPolicy || {}) },
  };
}

module.exports = {
  buildRuntimePolicies,
};
