"use strict";

const POLICY_VERSION = "1.0.0";
const POLICY = Object.freeze({
  FRESH_PROCESS_REQUIRED: "FRESH_PROCESS_REQUIRED",
  PROCESS_REUSE_ALLOWED: "PROCESS_REUSE_ALLOWED",
});

function getVisualExecutionIsolationPolicy(profile = "intel_arc_shared_memory") {
  return {
    contractName: "VisualExecutionIsolationPolicy",
    version: POLICY_VERSION,
    profile,
    mode: profile === "intel_arc_shared_memory"
      ? POLICY.FRESH_PROCESS_REQUIRED
      : POLICY.PROCESS_REUSE_ALLOWED,
  };
}

function requireFreshVisualWorker({
  profile = "intel_arc_shared_memory",
  workerPid,
  previousHeavyInferenceInProcess = false,
  isolationEvidence,
}) {
  const policy = getVisualExecutionIsolationPolicy(profile);
  if (policy.mode === POLICY.FRESH_PROCESS_REQUIRED
    && (!workerPid || previousHeavyInferenceInProcess || !isolationEvidence?.freshProcess)) {
    throw new Error("HEAVY_VISUAL_EXECUTION_REQUIRES_FRESH_PROCESS");
  }
  return policy;
}

module.exports = {
  POLICY_VERSION,
  POLICY,
  getVisualExecutionIsolationPolicy,
  requireFreshVisualWorker,
};
