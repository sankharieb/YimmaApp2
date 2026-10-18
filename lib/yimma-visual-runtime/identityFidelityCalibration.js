"use strict";

const { MAD_THRESHOLD, MEMORY_RESERVE_BYTES, hash } = require("./structuralPoseABProof");

const SCALES = Object.freeze([0.3, 0.5, 0.7]);
const HUMAN_PASS_RULE = Object.freeze({ minimumProtectedTraitsPassed: 5, maximumProtectedTraitsUnclear: 1, overallRecognizable: "PASS", prohibitedDrift: "MAJOR" });
const PROTECTED_TRAITS = Object.freeze(["faceShape", "hairStyle", "hairColor", "roundGlasses", "blueOuterClothing", "yellowShirt", "facialProportions"]);

function assertScaleSet(scales) {
  if (JSON.stringify(scales) !== JSON.stringify(SCALES)) throw new Error("IDENTITY_CALIBRATION_SCALE_SET_INVALID");
  return true;
}
function assertPromptNoTraitLeakage(prompt) {
  const forbidden = ["round glasses", "blue jacket", "yellow shirt", "short dark hair"];
  const hit = forbidden.find((phrase) => prompt.toLowerCase().includes(phrase));
  if (hit) throw new Error(`IDENTITY_CALIBRATION_PROMPT_TRAIT_LEAKAGE:${hit}`);
  return true;
}
function createCandidateReview(scale) {
  return {
    scale,
    humanReviewStatus: "REQUIRED",
    traitReview: Object.fromEntries(PROTECTED_TRAITS.map((trait) => [trait, "UNCLEAR"])),
    overallIdentityRecognizable: "UNCLEAR",
    unwantedIdentityDrift: "UNCLEAR",
    identityPreservationEvidence: "REQUIRES_HUMAN_REVIEW",
  };
}
function evaluateHumanReview(review) {
  const passed = Object.values(review.traitReview).filter((value) => value === "PASS").length;
  const unclear = Object.values(review.traitReview).filter((value) => value === "UNCLEAR").length;
  const eligible = passed >= HUMAN_PASS_RULE.minimumProtectedTraitsPassed
    && unclear <= HUMAN_PASS_RULE.maximumProtectedTraitsUnclear
    && review.overallIdentityRecognizable === HUMAN_PASS_RULE.overallRecognizable
    && review.unwantedIdentityDrift !== HUMAN_PASS_RULE.prohibitedDrift;
  return { passedTraitCount: passed, unclearTraitCount: unclear, gate2Passed: eligible };
}
function createCalibrationRequest({ reference, derivedReference, priorRequest }) {
  const base = priorRequest.conditionedSpecification;
  assertPromptNoTraitLeakage(base.prompt);
  const request = {
    contractName: "IpAdapterIdentityFidelityCalibrationRequest",
    schemaVersion: "1.0.0",
    diagnosticId: "identity_6_4j_1",
    scales: SCALES,
    scaleListPersistedBeforeInference: true,
    meanAbsoluteDecodedPixelDifferenceThreshold: MAD_THRESHOLD,
    memoryReserveBytes: MEMORY_RESERVE_BYTES,
    maximumNewRealLocalImages: 3,
    structuralControlEnabled: false,
    productionExecutionEnabled: false,
    scene3ExecutionEnabled: false,
    candidate5GenerationEnabled: false,
    cloudInferenceCalls: 0,
    paidProviderCalls: 0,
    reference,
    derivedReference,
    mechanism: priorRequest.mechanism,
    imageEncoder: { repository: priorRequest.mechanism.repository, revision: priorRequest.mechanism.revision, className: "CLIPVisionModelWithProjection", alignment: "IMAGE_ENCODER_ALIGNMENT_PASS" },
    frozenSpecification: {
      baseModelId: base.baseModelId, baseRevision: base.baseRevision, prompt: base.prompt, negativePrompt: base.negativePrompt,
      seed: base.seed, width: base.width, height: base.height, steps: base.steps, guidanceScale: base.guidanceScale,
      scheduler: base.scheduler, dtype: base.dtype, device: base.device, outputFormat: base.outputFormat,
    },
  };
  return { ...request, requestHash: hash(request) };
}
function selectLowestPassing(candidates) {
  return candidates.filter((candidate) => candidate.gate2Passed).sort((a, b) => a.scale - b.scale)[0] || null;
}

module.exports = { SCALES, HUMAN_PASS_RULE, PROTECTED_TRAITS, assertScaleSet, assertPromptNoTraitLeakage, createCandidateReview, evaluateHumanReview, createCalibrationRequest, selectLowestPassing };
