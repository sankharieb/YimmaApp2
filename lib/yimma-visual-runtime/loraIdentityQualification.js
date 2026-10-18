"use strict";

const { MEMORY_RESERVE_BYTES, MAD_THRESHOLD, hash } = require("./structuralPoseABProof");

const FINAL_STATUSES = Object.freeze({
  QUALIFIED: "LORA_IDENTITY_CONDITIONING_QUALIFIED",
  REVIEW: "LORA_IDENTITY_REQUIRES_HUMAN_REVIEW",
  BLOCKED: "LORA_EXECUTION_PATH_BLOCKED",
  UNRESOLVED: "LORA_IDENTITY_FIDELITY_UNRESOLVED",
});
const RETIRED_IP_ADAPTER = Object.freeze({
  mechanism: "IP_ADAPTER",
  hardwareProfile: "intel_arc_shared_memory",
  status: "RETIRED_FOR_CURRENT_HARDWARE_STACK",
  reason: "NO_STABLE_IDENTITY_FIDELITY_OPERATING_RANGE",
  evidence: ["0.3 -> MAD 0", "0.5 -> MAD 0", "0.7 -> UR_RESULT_ERROR_DEVICE_LOST"],
});
const PROTECTED_TRAITS = Object.freeze(["faceShape", "hairStyle", "hairColor", "roundGlasses", "blueOuterClothing", "yellowShirt", "facialProportions"]);

function validateSourceReview(review) {
  const required = ["repository", "publisher", "revision", "license", "weightFilename", "baseModelFamily", "diffusersCompatibility", "localInferencePermission"];
  const missing = required.filter((field) => !review[field]);
  if (missing.length) return { pass: false, blocker: "NO_SUITABLE_PRETRAINED_GENERIC_IDENTITY_LORA", missing };
  if (review.licenseResolved !== true || review.localInferencePermission !== true || review.identityPurpose !== true) {
    return { pass: false, blocker: "NO_SUITABLE_PRETRAINED_GENERIC_IDENTITY_LORA", missing: [] };
  }
  return { pass: true, blocker: null, missing: [] };
}

function createExecutionRequest(source) {
  const specification = {
    baseModelId: "stable-diffusion-v1-5/stable-diffusion-v1-5",
    baseRevision: "5e14c8996e0892d2d78c53436e7f02a57f186a7c",
    loraRepository: source.repository,
    loraRevision: source.revision,
    loraWeightFilename: source.weightFilename,
    loraAdapterScale: source.expectedAdapterScale,
    prompt: "a generic adult portrait in a plain studio, neutral expression, no text, no logos",
    negativePrompt: "mascot, animal, child, text, logo, watermark",
    seed: 24681357,
    width: 256,
    height: 256,
    steps: 4,
    guidanceScale: 5.0,
    scheduler: "PNDMScheduler",
    dtype: "float16",
    device: "xpu",
  };
  const request = {
    contractName: "LoraIdentityQualificationRequest",
    schemaVersion: "1.0.0",
    diagnosticId: "lora_identity_6_4j_2",
    memoryReserveBytes: MEMORY_RESERVE_BYTES,
    meanAbsoluteDecodedPixelDifferenceThreshold: MAD_THRESHOLD,
    maximumNewRealLocalImages: 3,
    structuralControlEnabled: false,
    yimmaAssetsUsed: false,
    learnerAssetsUsed: false,
    candidate5GenerationEnabled: false,
    productionExecutionEnabled: false,
    scene3ExecutionEnabled: false,
    cloudInferenceCalls: 0,
    paidProviderCalls: 0,
    specification,
  };
  return { ...request, requestHash: hash(request) };
}

function assertGateOrder({ sourcePass, gate0Pass, gate1Pass, gate2Status }) {
  if (!sourcePass && (gate0Pass || gate1Pass)) throw new Error("LORA_SOURCE_GATE_MUST_PRECEDE_EXECUTION");
  if (!gate0Pass && gate1Pass) throw new Error("LORA_GATE0_MUST_PRECEDE_GATE1");
  if (!gate1Pass && gate2Status && gate2Status !== "NOT_RUN") throw new Error("LORA_GATE1_MUST_PRECEDE_GATE2");
  return true;
}

function evaluateGate0({ apiSupported, sourcePass, loadOnlyPassed, reserveBytes, executionProbePassed, pngValid, deviceLost, freshProcess }) {
  const passed = apiSupported && sourcePass && loadOnlyPassed && reserveBytes >= MEMORY_RESERVE_BYTES && executionProbePassed && pngValid && !deviceLost && freshProcess;
  return { gate0Passed: passed, status: passed ? "LORA_EXECUTION_QUALIFIED" : "LORA_EXECUTION_BLOCKED" };
}

function evaluateGate1({ baselinePngValid, loraPngValid, meanAbsoluteDecodedPixelDifference }) {
  const identityPathActive = baselinePngValid && loraPngValid && meanAbsoluteDecodedPixelDifference >= MAD_THRESHOLD;
  return { identityPathActive, status: identityPathActive ? "IDENTITY_PATH_ACTIVE" : "IDENTITY_PATH_INACTIVE" };
}

function evaluateHumanReview(review) {
  const values = Object.values(review.traitReview || {});
  const passedTraitCount = values.filter((value) => value === "PASS").length;
  const unclearTraitCount = values.filter((value) => value === "UNCLEAR").length;
  return {
    passedTraitCount,
    unclearTraitCount,
    gate2Passed: passedTraitCount >= 5 && unclearTraitCount <= 1 && review.overallIdentityRecognizable === "PASS" && review.unwantedIdentityDrift !== "MAJOR",
  };
}

function decideFinalStatus({ sourcePass, gate0Pass, gate1Pass, humanReview }) {
  if (!sourcePass || !gate0Pass) return FINAL_STATUSES.BLOCKED;
  if (!gate1Pass) return FINAL_STATUSES.UNRESOLVED;
  if (humanReview.identityHumanReviewStatus !== "COMPLETED") return FINAL_STATUSES.REVIEW;
  return evaluateHumanReview(humanReview).gate2Passed ? FINAL_STATUSES.QUALIFIED : FINAL_STATUSES.UNRESOLVED;
}

module.exports = { FINAL_STATUSES, RETIRED_IP_ADAPTER, PROTECTED_TRAITS, validateSourceReview, createExecutionRequest, assertGateOrder, evaluateGate0, evaluateGate1, evaluateHumanReview, decideFinalStatus };
