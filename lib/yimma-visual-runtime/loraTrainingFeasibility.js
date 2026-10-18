"use strict";

const MEMORY_RESERVE_BYTES = 536870912;
const FINAL_STATUSES = Object.freeze({ FEASIBLE: "LOCAL_LORA_TRAINING_FEASIBLE", NOT_FEASIBLE: "LOCAL_LORA_TRAINING_NOT_FEASIBLE_ON_ARC_140V", UNRESOLVED: "LOCAL_LORA_TRAINING_FEASIBILITY_UNRESOLVED" });

function classifyResolution({ resolution, requiredTrainingStackEstablished, reserveMeasured }) {
  if (!requiredTrainingStackEstablished) return { resolution, status: "UNKNOWN", reason: "TRAINING_STACK_NOT_ESTABLISHED" };
  if (reserveMeasured === false) return { resolution, status: "LIKELY_MEMORY_BLOCKED", reason: "RESERVE_NOT_MAINTAINED" };
  return { resolution, status: "POTENTIALLY_FEASIBLE", reason: "REQUIRES_TRAINING_GRAPH_MEASUREMENT" };
}
function evaluateSyntheticProbe(probe) {
  const passed = probe.tensorRequiresGrad && probe.forwardPassed && probe.backwardPassed && probe.gradientPresent && probe.optimizerStepPassed && probe.xpuSynchronized;
  return { passed, classification: passed ? "PASS" : "FAIL" };
}
function assertSafety(result) {
  if (result.syntheticOptimizerSteps > 1) throw new Error("TRAINING_FEASIBILITY_MAXIMUM_ONE_SYNTHETIC_OPTIMIZER_STEP");
  if (result.identityImagesUsed || result.yimmaImagesUsed || result.learnerImagesUsed) throw new Error("TRAINING_FEASIBILITY_IDENTITY_DATA_PROHIBITED");
  if (result.trainedLoraPersisted) throw new Error("TRAINING_FEASIBILITY_TRAINED_ADAPTER_PERSISTENCE_PROHIBITED");
  if (result.memoryReserveBytes !== MEMORY_RESERVE_BYTES) throw new Error("TRAINING_FEASIBILITY_RESERVE_IMMUTABLE");
  return true;
}
function decideFinalStatus({ autogradPassed, syntheticLoraPassed, peftRequired, peftInstalled, trainingGraphMeasured, reservePassed, deviceLost }) {
  if (!autogradPassed || !syntheticLoraPassed || deviceLost || reservePassed === false) return FINAL_STATUSES.NOT_FEASIBLE;
  if (peftRequired && !peftInstalled) return FINAL_STATUSES.UNRESOLVED;
  if (!trainingGraphMeasured) return FINAL_STATUSES.UNRESOLVED;
  return FINAL_STATUSES.FEASIBLE;
}
function createFutureContracts() {
  return {
    dataset: { contractName: "YimmaIdentityTrainingDataset", schemaVersion: "1.0.0", fields: ["characterId", "datasetVersion", "canonicalIdentityFingerprint", "approvedReferenceIds", "referenceHashes", "viewLabels", "poseLabels", "expressionLabels", "qualityApproval", "backgroundPolicy", "croppingPolicy", "prohibitedAssets", "trainingAuthorization", "datasetHash"], status: "FUTURE_ONLY" },
    specification: { contractName: "YimmaLoRATrainingSpecification", schemaVersion: "1.0.0", fields: ["baseModelRevision", "datasetVersion", "datasetHash", "targetModules", "rank", "alpha", "resolution", "batchSize", "gradientAccumulation", "precision", "optimizer", "learningRate", "maxSteps", "checkpointPolicy", "validationPolicy", "freshProcessPolicy", "memoryReserveBytes", "outputAdapterVersion"], unresolvedValues: "TO_BE_CALIBRATED", status: "FUTURE_ONLY" },
  };
}
module.exports = { MEMORY_RESERVE_BYTES, FINAL_STATUSES, classifyResolution, evaluateSyntheticProbe, assertSafety, decideFinalStatus, createFutureContracts };
