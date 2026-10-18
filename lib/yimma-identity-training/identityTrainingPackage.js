"use strict";

const crypto = require("crypto");
const fs = require("fs");
const path = require("path");

const DATASET_VERSION = "yimma_identity_dataset_v1";
const ADAPTER_VERSION = "yimma_identity_lora_v1";
const TRIGGER_WORD = "yimma_axolotl_v1";
const BASE_MODEL = "stable-diffusion-v1-5/stable-diffusion-v1-5";
const BASE_MODEL_REVISION = "5e14c8996e0892d2d78c53436e7f02a57f186a7c";
const MAX_OUTPUT_SIZE_BYTES = 200 * 1024 * 1024;

const CANDIDATE_METADATA = Object.freeze([
  ["canonical_front_v1", "front", "idle", "neutral"],
  ["canonical_three_quarter_left_v1", "three_quarter_left", "idle", "neutral"],
  ["canonical_three_quarter_right_v1", "three_quarter_right", "idle", "neutral"],
  ["canonical_side_left_v1", "side_left", "idle", "neutral"],
  ["canonical_side_right_v1", "side_right", "idle", "neutral"],
  ["expression_calm_v2", "front", "idle", "calm"],
  ["expression_celebrating_v2", "front", "celebrating", "celebrating"],
  ["expression_curious_v2_var1", "front", "idle", "curious"],
  ["expression_encouraging_v2", "front", "pointing", "encouraging"],
  ["expression_focused_v1", "front", "demonstrating", "focused"],
  ["expression_proud_v1_var2", "front", "celebrating", "proud"],
  ["pose_idle_v1", "front", "idle", "neutral"],
  ["pose_look_right_v1_var2", "three_quarter_right", "looking_right", "encouraging"],
  ["pose_point_right_v1_var3", "three_quarter_right", "pointing_right", "encouraging"],
  ["pose_brush_hair_v1", "three_quarter", "demonstrating", "focused"],
  ["pose_celebrate_v4", "front", "celebrating", "celebrating"],
  ["pose_pick_up_object_v5", "three_quarter", "demonstrating", "focused"],
  ["pose_mascot_brush_v1", "three_quarter", "demonstrating", "focused"],
  ["pose_mascot_celebrate_v1", "front", "celebrating", "celebrating"],
  ["pose_point_right_v1_var1", "three_quarter_right", "pointing_right", "encouraging"],
]);

function canonicalize(value) {
  if (Array.isArray(value)) return `[${value.map(canonicalize).join(",")}]`;
  if (value && typeof value === "object") return `{${Object.keys(value).sort().map((key) => `${JSON.stringify(key)}:${canonicalize(value[key])}`).join(",")}}`;
  return JSON.stringify(value);
}

function sha256(value) {
  return crypto.createHash("sha256").update(value).digest("hex");
}

function readJson(filePath) {
  return JSON.parse(fs.readFileSync(filePath, "utf8"));
}

function defaultAuthorization() {
  return {
    trainingExecutionEnabled: false,
    externalGpuTrainingAuthorized: false,
    yimmaIdentityLoraV1ApprovedForTraining: false,
    datasetApproved: false,
    trainingSpecificationApproved: false,
    outputContractApproved: false,
    approvedBy: null,
    approvedAt: null,
  };
}

function assertTrainingAuthorization(authorization) {
  const current = authorization || defaultAuthorization();
  const required = ["trainingExecutionEnabled", "externalGpuTrainingAuthorized", "yimmaIdentityLoraV1ApprovedForTraining", "datasetApproved", "trainingSpecificationApproved", "outputContractApproved"];
  const missing = required.filter((field) => current[field] !== true);
  if (missing.length > 0) {
    const error = new Error(`YIMMA_IDENTITY_TRAINING_NOT_AUTHORIZED: ${missing.join(", ")}`);
    error.code = "YIMMA_IDENTITY_TRAINING_NOT_AUTHORIZED";
    error.missingApprovals = missing;
    throw error;
  }
  return true;
}

function eligibilityFromReview(review) {
  return review?.status === "APPROVED";
}

function validateTrainingBounds(specification) {
  if (specification.baseModelRevision !== BASE_MODEL_REVISION) throw new Error("BASE_MODEL_REVISION_IMMUTABLE");
  if (![4, 8].includes(specification.rank)) throw new Error("LORA_RANK_OUT_OF_BOUNDS");
  if (specification.trainingSteps.minimum < 1000 || specification.trainingSteps.maximum > 2000 || specification.trainingSteps.minimum > specification.trainingSteps.maximum) throw new Error("LORA_TRAINING_STEPS_OUT_OF_BOUNDS");
  return true;
}

function validateOutputContract(output) {
  if (output.weightSizeBytes > MAX_OUTPUT_SIZE_BYTES) throw new Error("OUTPUT_CONTRACT_SIZE_EXCEEDED");
  if (output.format !== "safetensors") throw new Error("OUTPUT_CONTRACT_FORMAT_INVALID");
  return true;
}

function buildCaption({ viewAngle, pose, expression, bible }) {
  const palette = bible.canonicalPalette;
  return [
    TRIGGER_WORD,
    "pink axolotl-style educational mascot",
    `eye iris ${palette.eyeIris.hex}`,
    `side frills ${palette.frillAccent.hex}`,
    `primary body ${palette.primaryBody.hex}`,
    "rounded child-friendly proportions",
    "soft polished 3d educational render style",
    `view ${viewAngle.replace(/_/g, " ")}`,
    `pose ${pose.replace(/_/g, " ")}`,
    `expression ${expression.replace(/_/g, " ")}`,
  ].join(", ");
}

function buildCandidateRecords({ registry, bible }) {
  const byId = new Map(registry.assets.map((asset) => [asset.assetId, asset]));
  return CANDIDATE_METADATA.map(([assetId, viewAngle, pose, expression]) => {
    const asset = byId.get(assetId);
    if (!asset) throw new Error(`CANONICAL_TRAINING_CANDIDATE_MISSING_FROM_REGISTRY: ${assetId}`);
    const review = {
      status: "PENDING",
      reviewArtifact: null,
      reasons: ["Explicit Character Bible training approval has not been recorded for this image."],
      validationEvidence: {
        characterBiblePath: "data/character-bible/yimma-character-bible-v1.json",
        characterBibleVersion: bible.characterBibleVersion,
        verifiedCharacteristics: ["bodyCanon", "faceCanon", "frillCanon", "canonicalPalette"],
        gaps: [],
      },
    };
    return {
      assetId,
      sourcePath: asset.path,
      sha256: asset.sha256,
      width: asset.width,
      height: asset.height,
      backgroundType: asset.transparencyStatus === "transparent" ? "transparent" : "unknown",
      viewAngle,
      pose,
      expression,
      characterBibleReview: review,
      trainingEligible: eligibilityFromReview(review),
      caption: buildCaption({ viewAngle, pose, expression, bible }),
    };
  });
}

function effectiveManifest(candidates) {
  const images = candidates.filter((candidate) => candidate.trainingEligible === true && candidate.characterBibleReview.status === "APPROVED")
    .map((candidate) => ({ assetId: candidate.assetId, sourcePath: candidate.sourcePath, sha256: candidate.sha256, width: candidate.width, height: candidate.height, backgroundType: candidate.backgroundType, viewAngle: candidate.viewAngle, pose: candidate.pose, expression: candidate.expression, caption: candidate.caption }))
    .sort((left, right) => left.assetId.localeCompare(right.assetId));
  const manifest = { datasetVersion: DATASET_VERSION, triggerWord: TRIGGER_WORD, effectiveImageCount: images.length, images };
  return { ...manifest, datasetHash: sha256(canonicalize(manifest)) };
}

function coverage(candidates, effective) {
  const countBy = (items, key) => Object.fromEntries([...new Set(items.map((item) => item[key]))].sort().map((value) => [value, items.filter((item) => item[key] === value).length]));
  const missing = {
    angles: ["front", "three_quarter", "side"].filter((key) => !Object.keys(countBy(effective.images, "viewAngle")).some((value) => value.startsWith(key))),
    expressions: ["welcoming", "encouraging", "celebrating", "patient"].filter((key) => !Object.keys(countBy(effective.images, "expression")).includes(key)),
    poses: ["idle", "pointing", "demonstrating", "celebrating"].filter((key) => !Object.keys(countBy(effective.images, "pose")).some((value) => value.startsWith(key))),
  };
  return {
    datasetVersion: DATASET_VERSION,
    candidateImageCount: candidates.length,
    effectiveImageCount: effective.effectiveImageCount,
    candidateCoverage: { viewAngle: countBy(candidates, "viewAngle"), expression: countBy(candidates, "expression"), pose: countBy(candidates, "pose") },
    effectiveCoverage: { viewAngle: countBy(effective.images, "viewAngle"), expression: countBy(effective.images, "expression"), pose: countBy(effective.images, "pose") },
    missingEffectiveCoverage: missing,
    datasetStatus: effective.effectiveImageCount >= 15 ? "READY_FOR_APPROVAL" : "INSUFFICIENT_APPROVED_REFERENCES",
    blockedReason: effective.effectiveImageCount >= 15 ? null : "Fewer than 15 explicitly approved training references are present in the effective dataset.",
  };
}

function buildSpecification() {
  const specification = {
    adapterVersion: ADAPTER_VERSION,
    triggerWord: TRIGGER_WORD,
    baseModel: BASE_MODEL,
    baseModelRevision: BASE_MODEL_REVISION,
    baseModelProvenance: "Matches the previously proven XPU inference base revision.",
    resolution: 512,
    rank: 4,
    allowedRankEscalation: 8,
    learningRate: 0.0001,
    trainingSteps: { minimum: 1000, maximum: 2000 },
    optimizer: "REQUIRES_APPROVAL",
    scheduler: "REQUIRES_APPROVAL",
    precision: "REQUIRES_APPROVAL",
    batchSize: "REQUIRES_APPROVAL",
    gradientAccumulation: "REQUIRES_APPROVAL",
    seed: "REQUIRES_APPROVAL",
    checkpointPolicy: "REQUIRES_APPROVAL",
    saveFrequency: "REQUIRES_APPROVAL",
    loraTargetModules: "REQUIRES_APPROVAL",
    captionStrategy: "deterministic_identity_core_plus_view_pose_expression",
    datasetShuffleBehavior: "REQUIRES_APPROVAL",
    augmentationPolicy: "REQUIRES_APPROVAL",
    executionState: "TRAINING_DISABLED_PENDING_EXPLICIT_APPROVAL",
  };
  validateTrainingBounds(specification);
  return specification;
}

function validateCaptions(images) {
  const duplicateCaptions = new Set(); const seen = new Set(); const errors = [];
  for (const image of images) {
    if (!image.caption.includes(TRIGGER_WORD)) errors.push({ assetId: image.assetId, code: "CAPTION_TRIGGER_MISSING" });
    if (seen.has(image.caption)) duplicateCaptions.add(image.caption); seen.add(image.caption);
  }
  return { valid: errors.length === 0, effectiveCaptionCount: images.length, errors, duplicateCaptions: [...duplicateCaptions].sort(), triggerWord: TRIGGER_WORD };
}

function buildPackage({ projectRoot }) {
  const registry = readJson(path.join(projectRoot, "assets", "yimma-studio", "asset-registry.json"));
  const bible = readJson(path.join(projectRoot, "data", "character-bible", "yimma-character-bible-v1.json"));
  const candidates = buildCandidateRecords({ registry, bible });
  const manifest = effectiveManifest(candidates);
  const coverageReport = coverage(candidates, manifest);
  const specification = buildSpecification();
  const authorization = defaultAuthorization();
  const captionReport = validateCaptions(manifest.images);
  const finalStatus = coverageReport.datasetStatus === "INSUFFICIENT_APPROVED_REFERENCES" ? "YIMMA_IDENTITY_TRAINING_PACKAGE_BLOCKED" : "YIMMA_IDENTITY_TRAINING_PACKAGE_READY_FOR_REVIEW";
  return { candidates, manifest, coverageReport, specification, authorization, captionReport, finalStatus };
}

module.exports = { DATASET_VERSION, ADAPTER_VERSION, TRIGGER_WORD, BASE_MODEL, BASE_MODEL_REVISION, MAX_OUTPUT_SIZE_BYTES, canonicalize, sha256, defaultAuthorization, assertTrainingAuthorization, eligibilityFromReview, validateTrainingBounds, validateOutputContract, buildCaption, buildCandidateRecords, effectiveManifest, coverage, validateCaptions, buildPackage };
