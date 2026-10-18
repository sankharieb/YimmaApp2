"use strict";

const crypto = require("crypto");
const fs = require("fs");
const path = require("path");
const sharp = require("sharp");

const ROOT = path.resolve(__dirname, "..");
const APPROVAL_STATE = "REJECTED_BY_HUMAN_GRIP_REVIEW";
const PATHS = Object.freeze({
  calibration: "data/motion-assets/helper_brush_grip_calibration_v1.json",
  body: "assets/learners/generic_stylized_child_v1/motion-layers/brush_hair_downward_stroke_v1/body_base.png",
  upperArm: "assets/learners/generic_stylized_child_v1/motion-layers/brush_hair_downward_stroke_v1/right_upper_arm_static.png",
  forearm: "assets/learners/generic_stylized_child_v1/motion-layers/brush_hair_downward_stroke_v1/right_forearm.png",
  handBack: "assets/learners/generic_stylized_child_v1/interaction-layers/right_hand_grip_ready_near_head_v1/hand_back.png",
  handFront: "assets/learners/generic_stylized_child_v1/interaction-layers/right_hand_grip_ready_near_head_v1/hand_front.png",
  brush: "assets/environments/hygiene/object_hair_brush_v2.png",
  assetPackage: "data/motion-assets/helper_brush_hair_option_a_v1.motion-asset-package.json",
  motionProof: "data/motion-assets/helper_brush_hair_option_a_v1.motion-proof.json",
  motionVideo: "data/motion-assets/previews/helper_brush_hair_option_a_v1/brush_stroke_motion_proof.mp4",
  motionClip: "data/motion-assets/helper_brush_hair_option_a_v1.motion-action-clip.json",
  approval: "data/human-review/reviews/helper_brush_grip_candidate_al_v1.approval.json",
  report: "data/motion-assets/helper_brush_grip_candidate_al_v1.static-preview.json",
  fullBody: "data/motion-assets/previews/helper_brush_grip_candidate_al_v1/candidate_al_static_full_body.png",
  closeup: "data/motion-assets/previews/helper_brush_grip_candidate_al_v1/candidate_al_static_grip_closeup.png",
});

const EXPECTED = Object.freeze({
  calibration: "e17317484c665e6a2d6915d6caa6e475a61e4bb68b21bcbcd9e89bd779b39aa3",
  body: "2618565f0417a8d7e5e4e42f10b531869634f355edeee292d19749a2e709a54e",
  upperArm: "7e823d2d276532a6b6b3c29a8cc1b5fce2747c1ba30eb13011a6649b61d78116",
  forearm: "295ee6fe09b783d7e3957d5816a21ffcdb7db3864bf94024bbf4997ae51a803e",
  handBack: "cfec3165256c42ac26855f3a0d095ae240802072ed088e9af28a7640cc2d9cad",
  handFront: "162924646c26ca2f4676f6ba684d38662dceb906aa20ee417a6d31eb5bf90398",
  brush: "d0743aac207f1535ed32f039e581a1c89583addfa2003bc19531752407b4d819",
  motionVideo: "5f67cd055779fe20d0f1ebf54a70e60486d6168b6cb7ce96c4c3605230bb2db8",
  motionClip: "bdc2c9e74e50b8e793c79e1b329fda81b7ec18a8e0b677323e23d36bca4bb51f",
});

const BRUSH_SOURCE_HANDLE_ANCHOR = Object.freeze({ x: 513, y: 850 });
const CLOSEUP = Object.freeze({ left: 150, top: 40, width: 520, height: 600, outputWidth: 1300, outputHeight: 1500 });

function absolute(relativePath) { return path.join(ROOT, relativePath); }
function sha256(value) { return crypto.createHash("sha256").update(value).digest("hex"); }
function readVerified(relativePath, expectedSha) {
  const bytes = fs.readFileSync(absolute(relativePath));
  const actual = sha256(bytes);
  if (actual !== expectedSha) throw new Error(`FROZEN_INPUT_SHA_MISMATCH:${relativePath}:${actual}`);
  return bytes;
}
function writeIfChanged(relativePath, value) {
  const target = absolute(relativePath);
  const bytes = Buffer.isBuffer(value) ? value : Buffer.from(value);
  fs.mkdirSync(path.dirname(target), { recursive: true });
  if (fs.existsSync(target) && fs.readFileSync(target).equals(bytes)) return false;
  fs.writeFileSync(target, bytes);
  return true;
}
function imageData(bytes) { return `data:image/png;base64,${bytes.toString("base64")}`; }
function esc(value) { return value.replace(/&/g, "&amp;").replace(/"/g, "&quot;"); }
function brushTransform(candidate) {
  return `translate(${candidate.brushHandleAnchor.x} ${candidate.brushHandleAnchor.y}) rotate(${candidate.rotationDegrees}) scale(${candidate.intrinsicScale}) translate(${-BRUSH_SOURCE_HANDLE_ANCHOR.x} ${-BRUSH_SOURCE_HANDLE_ANCHOR.y})`;
}
function previewSvg(images, candidate) {
  return Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="1024" height="1536" viewBox="0 0 1024 1536"><rect width="1024" height="1536" fill="#eef2f5"/><image width="1024" height="1536" href="${esc(images.upperArm)}"/><image width="1024" height="1536" href="${esc(images.body)}"/><image width="1024" height="1536" href="${esc(images.forearm)}"/><image width="1024" height="1536" href="${esc(images.handBack)}"/><image width="1024" height="1024" href="${esc(images.brush)}" transform="${brushTransform(candidate)}"/><image width="1024" height="1536" href="${esc(images.handFront)}"/></svg>`);
}
function validateCandidate(candidate) {
  if (!candidate || candidate.id !== "AL") throw new Error("CANDIDATE_AL_NOT_FOUND_IN_CALIBRATION");
  const expected = {
    scaleRelativeToRejectedProofPercent: 60,
    intrinsicScale: 0.13902829,
    rotationDegrees: -15,
    translation: { x: 0, y: 0 },
    brushHandleAnchor: { x: 302, y: 314 },
    handGripAnchor: { x: 302, y: 314 },
    handFrontOcclusionPixels: 279,
  };
  const actual = {
    scaleRelativeToRejectedProofPercent: candidate.scaleRelativeToRejectedProofPercent,
    intrinsicScale: candidate.intrinsicScale,
    rotationDegrees: candidate.rotationDegrees,
    translation: candidate.translation,
    brushHandleAnchor: candidate.brushHandleAnchor,
    handGripAnchor: candidate.handGripAnchor,
    handFrontOcclusionPixels: candidate.metrics?.handFrontOcclusionPixels,
  };
  if (JSON.stringify(actual) !== JSON.stringify(expected)) throw new Error(`CANDIDATE_AL_GEOMETRY_MISMATCH:${JSON.stringify(actual)}`);
}

async function buildHelperBrushGripCandidateAlPreview() {
  const calibrationBytes = readVerified(PATHS.calibration, EXPECTED.calibration);
  const frozen = {};
  for (const key of ["body", "upperArm", "forearm", "handBack", "handFront", "brush", "motionVideo", "motionClip"]) frozen[key] = readVerified(PATHS[key], EXPECTED[key]);
  const protectedBefore = Object.fromEntries(["motionVideo", "motionClip"].map((key) => [key, { sha256: sha256(frozen[key]), mtimeMs: fs.statSync(absolute(PATHS[key])).mtimeMs }]));
  const calibration = JSON.parse(calibrationBytes.toString("utf8"));
  const candidate = calibration.candidates.find((item) => item.id === "AL");
  validateCandidate(candidate);
  const assetPackage = JSON.parse(fs.readFileSync(absolute(PATHS.assetPackage), "utf8"));
  if (assetPackage.approval?.state !== "APPROVED_FOR_MOTION" || assetPackage.approval?.humanApproved !== true) throw new Error("APPROVED_DECOMPOSITION_ASSETS_REQUIRED");
  const motionProof = JSON.parse(fs.readFileSync(absolute(PATHS.motionProof), "utf8"));
  if (motionProof.approval?.state !== "REJECTED_BY_HUMAN_VISUAL_REVIEW") throw new Error("PREVIOUS_MOTION_PROOF_MUST_REMAIN_REJECTED");
  const images = Object.fromEntries(["body", "upperArm", "forearm", "handBack", "handFront", "brush"].map((key) => [key, imageData(frozen[key])]));
  const fullBodyBytes = await sharp(previewSvg(images, candidate)).png({ compressionLevel: 9 }).toBuffer();
  const closeupBytes = await sharp(fullBodyBytes).extract({ left: CLOSEUP.left, top: CLOSEUP.top, width: CLOSEUP.width, height: CLOSEUP.height }).resize(CLOSEUP.outputWidth, CLOSEUP.outputHeight, { fit: "fill", kernel: sharp.kernel.lanczos3 }).png({ compressionLevel: 9 }).toBuffer();
  writeIfChanged(PATHS.fullBody, fullBodyBytes);
  writeIfChanged(PATHS.closeup, closeupBytes);
  const protectedAfter = Object.fromEntries(["motionVideo", "motionClip"].map((key) => [key, { sha256: sha256(fs.readFileSync(absolute(PATHS[key]))), mtimeMs: fs.statSync(absolute(PATHS[key])).mtimeMs }]));
  if (JSON.stringify(protectedAfter) !== JSON.stringify(protectedBefore)) throw new Error("STATIC_PREVIEW_MODIFIED_MOTION_ARTIFACT");
  const approvalBody = {
    contractName: "HumanBrushGripGeometryApproval",
    schemaVersion: "1.0.0",
    reviewId: "human_review_helper_brush_grip_candidate_al_v1_2026_09_08",
    decision: APPROVAL_STATE,
    selectedCandidateId: "AL",
    selectedFromCalibration: { path: PATHS.calibration, sha256: EXPECTED.calibration, calibrationReportSha256: calibration.reportSha256 },
    geometry: candidate,
    explicitlyNotApproved: [{ candidateId: "AN", approved: false }],
    scope: {
      staticBrushGripGeometryApprovedForLocalMotionProof: false,
      previousStaticApprovalSuperseded: true,
      previousMotionApproved: false,
      finalBrushingAnimationApproved: false,
      productionRuntimeApproved: false,
      lessonIntegrationApproved: false,
      motionActionClipProductionUseApproved: false,
      decompositionAssetApprovalPreserved: true,
    },
    sourceIntegrity: { brushSha256: EXPECTED.brush, handBackSha256: EXPECTED.handBack, handFrontSha256: EXPECTED.handFront },
  };
  const approval = { ...approvalBody, recordSha256: sha256(Buffer.from(JSON.stringify(approvalBody))) };
  writeIfChanged(PATHS.approval, `${JSON.stringify(approval, null, 2)}\n`);
  const reportBody = {
    contractName: "CandidateALStaticGripHumanReviewPreview",
    schemaVersion: "1.0.0",
    scope: "STATIC_PREVIEW_ONLY",
    approvalRecordPath: PATHS.approval,
    approvalState: APPROVAL_STATE,
    candidateGeometrySource: { path: PATHS.calibration, sha256: EXPECTED.calibration, candidateId: "AL", valuesReadDirectly: true },
    candidate,
    drawOrder: ["right_upper_arm_static", "body_base", "right_forearm", "hand_back", "object_hair_brush_v2", "hand_front"],
    outputs: {
      fullBody: { path: PATHS.fullBody, width: 1024, height: 1536, sha256: sha256(fullBodyBytes) },
      closeup: { path: PATHS.closeup, width: CLOSEUP.outputWidth, height: CLOSEUP.outputHeight, sourceCrop: { left: CLOSEUP.left, top: CLOSEUP.top, width: CLOSEUP.width, height: CLOSEUP.height }, sha256: sha256(closeupBytes) },
    },
    integrity: {
      brush: { path: PATHS.brush, sha256: EXPECTED.brush, unchanged: true },
      handBack: { path: PATHS.handBack, sha256: EXPECTED.handBack, unchanged: true },
      handFront: { path: PATHS.handFront, sha256: EXPECTED.handFront, unchanged: true },
      body: { path: PATHS.body, sha256: EXPECTED.body, unchanged: true },
      upperArm: { path: PATHS.upperArm, sha256: EXPECTED.upperArm, unchanged: true },
      forearm: { path: PATHS.forearm, sha256: EXPECTED.forearm, unchanged: true },
      previousMotionVideo: { path: PATHS.motionVideo, sha256: EXPECTED.motionVideo, unchanged: true, state: "REJECTED_BY_HUMAN_VISUAL_REVIEW" },
      motionActionClip: { path: PATHS.motionClip, sha256: EXPECTED.motionClip, unchanged: true },
    },
    execution: { motionGenerated: false, gifGenerated: false, providerCalls: 0, openAiCalls: 0, artworkGenerated: false, productionIntegrationChanged: false, lessonIntegrationChanged: false },
    humanVisualReviewRequired: true,
  };
  const report = { ...reportBody, reportSha256: sha256(Buffer.from(JSON.stringify(reportBody))) };
  writeIfChanged(PATHS.report, `${JSON.stringify(report, null, 2)}\n`);
  return report;
}

async function main() { process.stdout.write(`${JSON.stringify(await buildHelperBrushGripCandidateAlPreview(), null, 2)}\n`); }
if (require.main === module) main().catch((error) => { console.error(error.stack || error); process.exit(1); });
module.exports = { APPROVAL_STATE, PATHS, EXPECTED, buildHelperBrushGripCandidateAlPreview };
