"use strict";

const crypto = require("crypto");
const { MAD_THRESHOLD, MEMORY_RESERVE_BYTES, hash } = require("./structuralPoseABProof");
const { requireFreshVisualWorker } = require("./visualExecutionIsolationPolicy");

const MECHANISM = Object.freeze({
  id: "ip_adapter_sd15_reference_image_v1",
  repository: "h94/IP-Adapter",
  revision: "018e402774aeeddd60609b4ecdb7e298259dc729",
  license: "apache-2.0",
  weightName: "ip-adapter_sd15.bin",
  subfolder: "models",
  status: "SUPPORTED",
});

function stable(value) {
  if (Array.isArray(value)) return value.map(stable);
  if (value && typeof value === "object") {
    return Object.fromEntries(Object.keys(value).sort().map((key) => [key, stable(value[key])]));
  }
  return value;
}

function createIdentityRequest(reference) {
  const prompt = "clean stylized portrait of a person standing against a plain studio background, full body, neutral pose, no text, no logos";
  const common = {
    baseModelId: "stable-diffusion-v1-5/stable-diffusion-v1-5",
    baseRevision: "5e14c8996e0892d2d78c53436e7f02a57f186a7c",
    prompt,
    promptHash: hash(prompt),
    negativePrompt: "mascot, animal, child, text, logo, watermark",
    seed: 24681357,
    width: 256,
    height: 256,
    steps: 4,
    guidanceScale: 5.0,
    scheduler: "PNDMScheduler",
    dtype: "float16",
    device: "xpu",
    outputFormat: "png",
  };
  const request = {
    contractName: "LocalIdentityConditioningRequest",
    schemaVersion: "1.0.0",
    diagnosticId: "identity_6_4j",
    createdBeforeInference: true,
    mechanism: MECHANISM,
    reference,
    meanAbsoluteDecodedPixelDifferenceThreshold: MAD_THRESHOLD,
    memoryReserveBytes: MEMORY_RESERVE_BYTES,
    allowedInferenceCount: 2,
    structuralControlEnabled: false,
    productionExecutionEnabled: false,
    scene3ExecutionEnabled: false,
    candidate5GenerationEnabled: false,
    cloudInferenceCalls: 0,
    paidProviderCalls: 0,
    remoteGenerationCalls: 0,
    baselineSpecification: { ...common, mode: "BASELINE", identity: { enabled: false } },
    conditionedSpecification: {
      ...common,
      mode: "IDENTITY_CONDITIONED",
      identity: { enabled: true, referenceSha256: reference.sha256, scale: 0.6 },
    },
  };
  return {
    ...request,
    requestHash: crypto.createHash("sha256").update(JSON.stringify(stable(request))).digest("hex"),
  };
}

function validateIdentityRequest(request) {
  if (request.meanAbsoluteDecodedPixelDifferenceThreshold !== MAD_THRESHOLD) throw new Error("IDENTITY_AB_THRESHOLD_INVALID");
  if (request.memoryReserveBytes !== MEMORY_RESERVE_BYTES) throw new Error("IDENTITY_AB_RESERVE_INVALID");
  if (request.allowedInferenceCount !== 2) throw new Error("IDENTITY_AB_INFERENCE_COUNT_INVALID");
  if (request.structuralControlEnabled !== false) throw new Error("IDENTITY_AB_STRUCTURAL_CONTROL_PROHIBITED");
  return true;
}

function executionEquivalence(request) {
  const baseline = { ...request.baselineSpecification };
  const conditioned = { ...request.conditionedSpecification };
  delete baseline.mode;
  delete conditioned.mode;
  delete baseline.identity;
  delete conditioned.identity;
  const equivalent = JSON.stringify(stable(baseline)) === JSON.stringify(stable(conditioned));
  return {
    equivalent,
    exactDifferences: equivalent ? ["identity conditioning disabled vs enabled"] : ["unexpected non-identity specification difference"],
    baselineSpecificationHash: hash(request.baselineSpecification),
    conditionedSpecificationHash: hash(request.conditionedSpecification),
  };
}

function createHumanReview() {
  return {
    contractName: "GenericIdentityHumanReview",
    schemaVersion: "1.0.0",
    identityHumanReviewStatus: "REQUIRED",
    traitReview: {
      faceShape: "UNCLEAR",
      hairStyle: "UNCLEAR",
      hairColor: "UNCLEAR",
      glasses: "UNCLEAR",
      jacketColor: "UNCLEAR",
      shirtColor: "UNCLEAR",
      facialProportions: "UNCLEAR",
    },
    overallIdentityRecognizable: "UNCLEAR",
    unwantedIdentityDrift: "UNCLEAR",
    identityPreservationResult: "REQUIRES_HUMAN_REVIEW",
    reviewer: null,
    reviewedAt: null,
  };
}

function evaluateMachineGate({ baselineValid, conditionedValid, equivalence, mad }) {
  const identityPathActive = baselineValid && conditionedValid && equivalence && mad >= MAD_THRESHOLD;
  return {
    identityPathActive,
    machineStatus: identityPathActive ? "IDENTITY_PATH_ACTIVE_REQUIRES_HUMAN_REVIEW" : "IDENTITY_PATH_NOT_ACTIVE",
  };
}

module.exports = {
  MECHANISM,
  createIdentityRequest,
  createHumanReview,
  evaluateMachineGate,
  executionEquivalence,
  validateIdentityRequest,
  requireFreshVisualWorker,
};
