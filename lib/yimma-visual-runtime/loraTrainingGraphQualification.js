"use strict";

const { MEMORY_RESERVE_BYTES, FINAL_STATUSES } = require("./loraTrainingFeasibility");

function classifyGraphProbe(probe) {
  if (probe.dependencyOnly) return { status: FINAL_STATUSES.UNRESOLVED, blocker: "TRAINING_RUNTIME_INCOMPATIBLE" };
  if (probe.deviceLost) return { status: FINAL_STATUSES.NOT_FEASIBLE, blocker: "BACKWARD_DEVICE_LOST" };
  if (probe.reservePassed === false) return { status: FINAL_STATUSES.NOT_FEASIBLE, blocker: "TRAINING_MEMORY_RESERVE_VIOLATED" };
  if (!probe.peftIntegrationPassed || !probe.adapterInjectionPassed) return { status: FINAL_STATUSES.NOT_FEASIBLE, blocker: "SD15_LORA_INJECTION_UNSUPPORTED" };
  if (!probe.forwardPassed || !probe.backwardPassed || !probe.optimizerStepPassed) return { status: FINAL_STATUSES.NOT_FEASIBLE, blocker: "CRITICAL_XPU_OPERATOR_UNSUPPORTED" };
  return { status: FINAL_STATUSES.FEASIBLE, blocker: null };
}
function assertGraphSafety(probe) {
  if (probe.syntheticOptimizerSteps > 1) throw new Error("TRAINING_GRAPH_ONE_STEP_CAP_EXCEEDED");
  if (probe.identityImagesUsed || probe.yimmaImagesUsed || probe.learnerImagesUsed || probe.genericIdentityImagesUsed) throw new Error("TRAINING_GRAPH_IDENTITY_INPUT_PROHIBITED");
  if (probe.trainedLoraPersisted) throw new Error("TRAINING_GRAPH_ADAPTER_PERSISTENCE_PROHIBITED");
  if (probe.memoryReserveBytes !== MEMORY_RESERVE_BYTES) throw new Error("TRAINING_GRAPH_RESERVE_IMMUTABLE");
  return true;
}
function classifyHigherResolutions({ probe256Passed, reservePassed }) {
  if (!probe256Passed) return [384, 512].map((resolution) => ({ resolution, status: "NOT_FEASIBLE_GIVEN_256_FAILURE" }));
  return [384, 512].map((resolution) => ({ resolution, status: reservePassed ? "UNKNOWN_REQUIRES_FORWARD_ONLY_MEASUREMENT" : "LIKELY_MEMORY_BLOCKED" }));
}
module.exports = { classifyGraphProbe, assertGraphSafety, classifyHigherResolutions };
