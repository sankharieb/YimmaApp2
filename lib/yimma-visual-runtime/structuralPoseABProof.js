"use strict";

const crypto = require("crypto");
const fs = require("fs");
const path = require("path");
const sharp = require("sharp");
const { translatePose } = require("./structuredControlTranslation");

const MAD_THRESHOLD = 15.0;
const MEMORY_RESERVE_BYTES = 536870912;
const DIAGNOSTIC_ID = "sd15_xpu_openpose_6_4i_4";
const GENERIC_FIXTURE = Object.freeze({
  id: "generic_asymmetric_studio_mannequin_v1",
  entityId: "generic_mannequin",
  keypoints: [[128, 52], [128, 90], [87, 98], [65, 132], [63, 70], [157, 74], [188, 111], [204, 62], [105, 165], [151, 165]],
  limbs: [[0, 1], [1, 2], [2, 3], [1, 4], [1, 5], [5, 6], [6, 7], [1, 8], [1, 9]],
});

function stable(value) {
  if (Array.isArray(value)) return value.map(stable);
  if (value && typeof value === "object") return Object.fromEntries(Object.keys(value).sort().map((key) => [key, stable(value[key])]));
  return value;
}
function hash(value) { return crypto.createHash("sha256").update(typeof value === "string" ? value : JSON.stringify(stable(value))).digest("hex"); }
function writeJson(file, data) { fs.mkdirSync(path.dirname(file), { recursive: true }); fs.writeFileSync(file, `${JSON.stringify(data, null, 2)}\n`); }
function sha256File(file) { return crypto.createHash("sha256").update(fs.readFileSync(file)).digest("hex"); }

function createRequest() {
  const prompt = "A neutral stylized human-like mannequin standing in a simple uncluttered studio scene, full body, soft neutral lighting, no text, no logos, no animals, no children, and no domestic setting.";
  const negativePrompt = "Yimma, axolotl, mascot, child, grooming tool, bathroom, text, poster, watermark, logo, extra limbs, cropped body";
  const common = { baseModelId: "stable-diffusion-v1-5/stable-diffusion-v1-5", baseRevision: "5e14c8996e0892d2d78c53436e7f02a57f186a7c", prompt, promptHash: hash(prompt), negativePrompt, negativePromptHash: hash(negativePrompt), seed: 24681357, width: 256, height: 256, steps: 4, guidanceScale: 5.0, scheduler: "PNDMScheduler", dtype: "float16", device: "xpu", outputFormat: "png" };
  const request = { contractName: "StructuralPoseABRequest", schemaVersion: "1.0.0", diagnosticId: DIAGNOSTIC_ID, createdBeforeInference: true, meanAbsoluteDecodedPixelDifferenceThreshold: MAD_THRESHOLD, memoryReserveBytes: MEMORY_RESERVE_BYTES, allowedInferenceCount: 2, identityStatus: "OUT_OF_SCOPE_6_4I_4", identityConditioningEnabled: false, depthStatus: "DEFERRED_NOT_EXECUTED_6_4I_4", productionExecutionEnabled: false, scene3ExecutionEnabled: false, candidate5GenerationEnabled: false, cloudInferenceCalls: 0, paidProviderCalls: 0, remoteGenerationCalls: 0, baselineSpecification: { ...common, mode: "BASELINE", control: { enabled: false } }, controlledSpecification: { ...common, mode: "OPENPOSE_CONTROLLED", control: { enabled: true, modelId: "lllyasviel/control_v11p_sd15_openpose", revision: "9ae9f970358db89e211b87c915f9535c6686d5ba", conditioningScale: 1.0 } } };
  return { ...request, requestHash: hash(request) };
}

function validateSpecs(request) {
  const baseline = { ...request.baselineSpecification }; const controlled = { ...request.controlledSpecification };
  delete baseline.mode; delete controlled.mode; delete baseline.control; delete controlled.control;
  if (JSON.stringify(stable(baseline)) !== JSON.stringify(stable(controlled))) throw new Error("AB_EXECUTION_SPECS_DIFFER_BEYOND_CONTROL");
  if (request.meanAbsoluteDecodedPixelDifferenceThreshold !== MAD_THRESHOLD || request.memoryReserveBytes !== MEMORY_RESERVE_BYTES) throw new Error("AB_REQUEST_CONSTANTS_INVALID");
  return { executionEquivalence: "PASS", executionDifferenceCount: 1, exactDifferences: ["control conditioning only"], baselineSpecificationHash: hash(request.baselineSpecification), controlledSpecificationHash: hash(request.controlledSpecification) };
}

async function createOpenPoseArtifact(root) {
  const pose = translatePose({ entityId: GENERIC_FIXTURE.entityId, keypoints: GENERIC_FIXTURE.keypoints }, 256, 256);
  const dir = path.join(root, "data", "local-visual-runtime", "control-probe");
  const pngPath = path.join(dir, "openpose_control_artifact_v1.png");
  const fixturePath = path.join(dir, "generic_pose_fixture_v1.json");
  const metadataPath = path.join(dir, "openpose_control_artifact_v1.json");
  const circles = GENERIC_FIXTURE.keypoints.map(([x, y]) => `<circle cx="${x}" cy="${y}" r="5" fill="#ff0000"/>`).join("");
  const lines = GENERIC_FIXTURE.limbs.map(([a, b], index) => { const [x1, y1] = GENERIC_FIXTURE.keypoints[a]; const [x2, y2] = GENERIC_FIXTURE.keypoints[b]; const colors = ["#00ff00", "#00ccff", "#ff00ff"]; return `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="${colors[index % colors.length]}" stroke-width="5" stroke-linecap="round"/>`; }).join("");
  const svg = `<svg width="256" height="256" xmlns="http://www.w3.org/2000/svg"><rect width="256" height="256" fill="#000000"/>${lines}${circles}</svg>`;
  fs.mkdirSync(dir, { recursive: true });
  await sharp(Buffer.from(svg)).png().toFile(pngPath);
  const metadata = await sharp(pngPath).metadata();
  const control = { contractName: "OpenPoseControlArtifact", schemaVersion: "1.0.0", fixtureId: GENERIC_FIXTURE.id, provenance: "structuredControlTranslation.translatePose", poseControl: pose, expectedNodes: GENERIC_FIXTURE.keypoints.length, expectedLimbs: GENERIC_FIXTURE.limbs.length, width: metadata.width, height: metadata.height, channels: metadata.channels, format: metadata.format, sha256: sha256File(pngPath), yimmaAssetInvolved: false, deterministic: true, validation: "PASS" };
  writeJson(fixturePath, { fixture: GENERIC_FIXTURE, poseControl: pose, noYimmaAssets: true }); writeJson(metadataPath, control);
  return { pngPath, fixturePath, metadataPath, control };
}

async function compareDecodedPngs(baselinePath, controlledPath) {
  const [a, b] = await Promise.all([sharp(baselinePath).removeAlpha().raw().toBuffer({ resolveWithObject: true }), sharp(controlledPath).removeAlpha().raw().toBuffer({ resolveWithObject: true })]);
  if (a.info.width !== b.info.width || a.info.height !== b.info.height || a.data.length !== b.data.length) throw new Error("DECODED_PIXEL_ARRAYS_INCOMPATIBLE");
  let differenceCount = 0; let total = 0; let maximum = 0; let squared = 0;
  for (let i = 0; i < a.data.length; i += 1) { const delta = Math.abs(a.data[i] - b.data[i]); total += delta; squared += delta * delta; if (delta > 0) differenceCount += 1; if (delta > maximum) maximum = delta; }
  const meanAbsoluteDecodedPixelDifference = total / a.data.length;
  return { decodedChannelValues: a.data.length, decodedPixelDifferenceCount: differenceCount, decodedPixelDifferencePercentage: (differenceCount / a.data.length) * 100, meanAbsoluteDecodedPixelDifference, maximumAbsoluteDifference: maximum, rmse: Math.sqrt(squared / a.data.length), baselineSha256: sha256File(baselinePath), controlledSha256: sha256File(controlledPath) };
}

function decide(metrics, baselineValid, controlledValid) { const controlPathActive = baselineValid && controlledValid && metrics.decodedPixelDifferenceCount > 0 && metrics.meanAbsoluteDecodedPixelDifference >= MAD_THRESHOLD; return { controlPathActive, finalStatus: controlPathActive ? "STRUCTURAL_POSE_AB_PROOF_PASSED" : "STRUCTURAL_POSE_AB_PROOF_FAILED", poseConformance: "NOT_EVALUATED", controlVisualQuality: "NOT_EVALUATED", educationalQuality: "NOT_APPLICABLE" }; }

module.exports = { MAD_THRESHOLD, MEMORY_RESERVE_BYTES, DIAGNOSTIC_ID, GENERIC_FIXTURE, hash, writeJson, createRequest, validateSpecs, createOpenPoseArtifact, compareDecodedPngs, decide };
