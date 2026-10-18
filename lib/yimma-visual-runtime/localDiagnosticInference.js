"use strict";

const crypto = require("crypto");
const fs = require("fs");
const path = require("path");

const DIAGNOSTIC_ID = "sd15_local_inference_6_4h_v1";
const ARTIFACT_TYPE = "NON_PRODUCTION_DIAGNOSTIC";
const REQUIRED_FALSE_LOCKS = ["productionExecutionEnabled", "scene3ExecutionEnabled", "candidate5GenerationEnabled"];

function stableJson(value) {
  if (Array.isArray(value)) return `[${value.map(stableJson).join(",")}]`;
  if (value && typeof value === "object") {
    return `{${Object.keys(value)
      .sort()
      .map((key) => `${JSON.stringify(key)}:${stableJson(value[key])}`)
      .join(",")}}`;
  }
  return JSON.stringify(value);
}

function sha256(value) {
  return crypto.createHash("sha256").update(value).digest("hex");
}

function executionSpecification(request) {
  return {
    diagnosticId: request.diagnosticId,
    artifactType: request.artifactType,
    modelPackageId: request.modelPackageId,
    modelRevision: request.modelRevision,
    backend: request.backend,
    device: request.device,
    width: request.width,
    height: request.height,
    seed: request.seed,
    numInferenceSteps: request.numInferenceSteps,
    guidanceScale: request.guidanceScale,
    prompt: request.prompt,
  };
}

function executionSpecificationHash(request) {
  return sha256(stableJson(executionSpecification(request)));
}

function validateDiagnosticRequest(request) {
  const errors = [];
  if (request.diagnosticId !== DIAGNOSTIC_ID) errors.push("DIAGNOSTIC_ID_MISMATCH");
  if (request.artifactType !== ARTIFACT_TYPE) errors.push("ARTIFACT_TYPE_MUST_BE_NON_PRODUCTION_DIAGNOSTIC");
  if (request.modelPackageId !== "sd15_openvino_int8_official_v1") errors.push("MODEL_PACKAGE_NOT_PINNED");
  if (request.modelRevision !== "cb4df51ea6b332962d8df636d6a4e0209c2f51e9") errors.push("MODEL_REVISION_NOT_PINNED");
  if (request.backend !== "openvino_gpu" || request.device !== "GPU") errors.push("LOCAL_GPU_STACK_MISMATCH");
  if (request.width !== 256 || request.height !== 256) errors.push("DIAGNOSTIC_RESOLUTION_MUST_BE_256");
  if (!Number.isInteger(request.seed)) errors.push("FIXED_INTEGER_SEED_REQUIRED");
  if (!Number.isInteger(request.numInferenceSteps) || request.numInferenceSteps < 1) errors.push("FIXED_INFERENCE_STEPS_REQUIRED");
  if (request.prompt !== "simple red cube centered on a plain light background") errors.push("GENERIC_DIAGNOSTIC_PROMPT_REQUIRED");
  if (request.productionEligible !== false || request.yimmaAsset !== false || request.candidateFrame !== false) {
    errors.push("NON_PRODUCTION_FLAGS_MUST_REMAIN_FALSE");
  }
  for (const lockName of REQUIRED_FALSE_LOCKS) {
    if (request.productionLocks?.[lockName] !== false) errors.push(`PRODUCTION_LOCK_MUST_REMAIN_FALSE:${lockName}`);
  }
  return { valid: errors.length === 0, errors };
}

function isDiagnosticPathExcludedFromProduction(relativePath) {
  const normalized = String(relativePath).replace(/\\/g, "/");
  return normalized.startsWith("data/local-visual-runtime/diagnostics/");
}

function assertSingleInferenceAllowed(executionPath, outputPath, request) {
  if (fs.existsSync(outputPath)) {
    throw new Error("DIAGNOSTIC_INFERENCE_ALREADY_EXECUTED_OUTPUT_EXISTS");
  }
  if (!fs.existsSync(executionPath)) return;
  const result = JSON.parse(fs.readFileSync(executionPath, "utf8"));
  if (result.executionSpecificationHash === executionSpecificationHash(request) && Number(result.diagnosticLocalGenerationCount) >= 1) {
    throw new Error("DIAGNOSTIC_INFERENCE_ALREADY_EXECUTED_FOR_SPECIFICATION");
  }
}

module.exports = {
  ARTIFACT_TYPE,
  DIAGNOSTIC_ID,
  executionSpecification,
  executionSpecificationHash,
  validateDiagnosticRequest,
  isDiagnosticPathExcludedFromProduction,
  assertSingleInferenceAllowed,
};
