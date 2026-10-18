"use strict";

const crypto = require("crypto");
const fs = require("fs");
const path = require("path");
const sharp = require("sharp");

const ROOT = path.resolve(__dirname, "..");
const REJECTION_STATE = "REJECTED_BY_HUMAN_GRIP_REVIEW";
const OFFSETS = Object.freeze([
  { id: "A", x: 0, y: 8 }, { id: "B", x: 6, y: 8 }, { id: "C", x: 12, y: 8 },
  { id: "D", x: 0, y: 14 }, { id: "E", x: 6, y: 14 }, { id: "F", x: 12, y: 14 },
  { id: "G", x: 0, y: 20 }, { id: "H", x: 6, y: 20 }, { id: "I", x: 12, y: 20 },
]);
const PATHS = Object.freeze({
  calibration: "data/motion-assets/helper_brush_grip_calibration_v1.json",
  priorApproval: "data/human-review/reviews/helper_brush_grip_candidate_al_v1.approval.json",
  priorPreviewReport: "data/motion-assets/helper_brush_grip_candidate_al_v1.static-preview.json",
  rejection: "data/human-review/reviews/helper_brush_grip_candidate_al_v1.grip-rejection.json",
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
  report: "data/motion-assets/helper_brush_grip_targeted_translation_v1.json",
  sheet: "data/motion-assets/previews/helper_brush_grip_targeted_translation_v1/targeted_brush_grip_translation_sheet.png",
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
const BRUSH = Object.freeze({ handleAnchor: { x: 513, y: 850 }, headRegionEndsAtY: 559, handleRegionStartsAtY: 560, centerlineStart: { x: 513, y: 560 }, centerlineEnd: { x: 513, y: 965 } });
const CROP = Object.freeze({ left: 160, top: 80, width: 360, height: 420, outputWidth: 594, outputHeight: 693 });

function absolute(relativePath) { return path.join(ROOT, relativePath); }
function sha256(value) { return crypto.createHash("sha256").update(value).digest("hex"); }
function round(value, places = 4) { const n = 10 ** places; return Math.round(value * n) / n; }
function readVerified(relativePath, expected) { const bytes = fs.readFileSync(absolute(relativePath)); const actual = sha256(bytes); if (actual !== expected) throw new Error(`FROZEN_INPUT_SHA_MISMATCH:${relativePath}:${actual}`); return bytes; }
function writeIfChanged(relativePath, value) { const target = absolute(relativePath); const bytes = Buffer.isBuffer(value) ? value : Buffer.from(value); fs.mkdirSync(path.dirname(target), { recursive: true }); if (fs.existsSync(target) && fs.readFileSync(target).equals(bytes)) return false; fs.writeFileSync(target, bytes); return true; }
function imageData(bytes) { return `data:image/png;base64,${bytes.toString("base64")}`; }
function esc(value) { return value.replace(/&/g, "&amp;").replace(/"/g, "&quot;"); }
function transformPoint(point, candidate) { const angle = candidate.rotationDegrees * Math.PI / 180; const dx = (point.x - BRUSH.handleAnchor.x) * candidate.intrinsicScale; const dy = (point.y - BRUSH.handleAnchor.y) * candidate.intrinsicScale; return { x: round(candidate.brushHandleAnchor.x + dx * Math.cos(angle) - dy * Math.sin(angle)), y: round(candidate.brushHandleAnchor.y + dx * Math.sin(angle) + dy * Math.cos(angle)) }; }
function transformFor(candidate) { return `translate(${candidate.brushHandleAnchor.x} ${candidate.brushHandleAnchor.y}) rotate(${candidate.rotationDegrees}) scale(${candidate.intrinsicScale}) translate(${-BRUSH.handleAnchor.x} ${-BRUSH.handleAnchor.y})`; }
function frameSvg(images, candidate) { return Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="1024" height="1536" viewBox="0 0 1024 1536"><rect width="1024" height="1536" fill="#eef2f5"/><image width="1024" height="1536" href="${esc(images.upperArm)}"/><image width="1024" height="1536" href="${esc(images.body)}"/><image width="1024" height="1536" href="${esc(images.forearm)}"/><image width="1024" height="1536" href="${esc(images.handBack)}"/><image width="1024" height="1024" href="${esc(images.brush)}" transform="${transformFor(candidate)}"/><image width="1024" height="1536" href="${esc(images.handFront)}"/></svg>`); }
function maskSvg(data, candidate) { return Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="1024" height="1536"><image width="1024" height="1024" href="${esc(data)}" transform="${transformFor(candidate)}"/></svg>`); }
function labelSvg(text) { return Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="594" height="67"><rect width="594" height="67" fill="#ffffff"/><text x="297" y="43" text-anchor="middle" font-family="Arial, sans-serif" font-weight="700" font-size="25" fill="#182230">${text}</text></svg>`); }
async function raw(relativePath) { return sharp(absolute(relativePath)).ensureAlpha().raw().toBuffer({ resolveWithObject: true }); }
function alphaAt(value, x, y) { return value.data[(y * value.info.width + x) * value.info.channels + 3]; }
async function sourceMask(yPredicate) { const { data, info } = await raw(PATHS.brush); const output = Buffer.from(data); for (let y = 0; y < info.height; y += 1) for (let x = 0; x < info.width; x += 1) { const offset = (y * info.width + x) * info.channels; if (!yPredicate(y)) output[offset + 3] = 0; else { output[offset] = 255; output[offset + 1] = 255; output[offset + 2] = 255; } } return imageData(await sharp(output, { raw: info }).png().toBuffer()); }
function lineCrossesRectangle(start, end, rectangle) { for (let step = 0; step <= 200; step += 1) { const amount = step / 200; const x = start.x + (end.x - start.x) * amount; const y = start.y + (end.y - start.y) * amount; if (x >= rectangle.x && x < rectangle.x + rectangle.width && y >= rectangle.y && y < rectangle.y + rectangle.height) return true; } return false; }
function analyzeMasks(handle, head, front, cavity, candidate) {
  let frontOcclusionPixels = 0; let headFrontOverlapPixels = 0; let minOcclusionY = Infinity; let maxOcclusionY = -Infinity; let visibleAbove = 0; let visibleBelow = 0;
  for (let y = 0; y < 1536; y += 1) for (let x = 0; x < 1024; x += 1) {
    const frontHere = alphaAt(front, x, y) > 8;
    if (alphaAt(head, x, y) > 8 && frontHere) headFrontOverlapPixels += 1;
    if (alphaAt(handle, x, y) > 8 && frontHere) { frontOcclusionPixels += 1; minOcclusionY = Math.min(minOcclusionY, y); maxOcclusionY = Math.max(maxOcclusionY, y); }
  }
  if (frontOcclusionPixels) for (let y = 0; y < 1536; y += 1) for (let x = 0; x < 1024; x += 1) {
    if (alphaAt(handle, x, y) <= 8 || alphaAt(front, x, y) > 8) continue;
    if (y < minOcclusionY) visibleAbove += 1;
    if (y > maxOcclusionY) visibleBelow += 1;
  }
  const centerlineStart = transformPoint(BRUSH.centerlineStart, candidate); const centerlineEnd = transformPoint(BRUSH.centerlineEnd, candidate);
  const hairTarget = { x: 330, y: 245 }; const bristle = candidate.bristleContactPoint; const hairTargetDistancePixels = round(Math.hypot(bristle.x - hairTarget.x, bristle.y - hairTarget.y));
  return { handleCenterline: { start: centerlineStart, end: centerlineEnd, crossesVisibleHandOpening: lineCrossesRectangle(centerlineStart, centerlineEnd, cavity) }, handFrontOcclusion: { pixels: frontOcclusionPixels, present: frontOcclusionPixels > 0, minY: Number.isFinite(minOcclusionY) ? minOcclusionY : null, maxY: Number.isFinite(maxOcclusionY) ? maxOcclusionY : null }, handleVisibilityAroundOcclusion: { visiblePixelsAbove: visibleAbove, visiblePixelsBelow: visibleBelow, visibleBothAboveAndBelow: visibleAbove > 0 && visibleBelow > 0 }, brushHeadClearOfFingers: { overlapPixels: headFrontOverlapPixels, clear: headFrontOverlapPixels === 0 }, viewerLeftHairReach: { target: hairTarget, bristleContactPoint: bristle, distancePixels: hairTargetDistancePixels, capable: hairTargetDistancePixels <= 40 } };
}
function supersedeAlApproval() {
  const approval = JSON.parse(fs.readFileSync(absolute(PATHS.priorApproval), "utf8"));
  approval.previousDecision = "STATIC_BRUSH_GRIP_GEOMETRY_APPROVED_FOR_LOCAL_MOTION_PROOF";
  approval.decision = REJECTION_STATE;
  approval.scope.staticBrushGripGeometryApprovedForLocalMotionProof = false;
  approval.scope.previousStaticApprovalSuperseded = true;
  approval.humanGripReview = { decision: REJECTION_STATE, findings: ["Handle sits behind or above the gripping fingers.", "Handle does not visibly enter the center of the C-shaped opening.", "Grip reads as a floating prop."], nextAction: "TARGETED_TRANSLATION_SEARCH_ONLY" };
  delete approval.recordSha256; approval.recordSha256 = sha256(Buffer.from(JSON.stringify(approval)));
  writeIfChanged(PATHS.priorApproval, `${JSON.stringify(approval, null, 2)}\n`);
  const preview = JSON.parse(fs.readFileSync(absolute(PATHS.priorPreviewReport), "utf8"));
  preview.approvalState = REJECTION_STATE; preview.humanGripReview = approval.humanGripReview; delete preview.reportSha256; preview.reportSha256 = sha256(Buffer.from(JSON.stringify(preview)));
  writeIfChanged(PATHS.priorPreviewReport, `${JSON.stringify(preview, null, 2)}\n`);
  return approval;
}

async function buildTargetedBrushGripTranslationSheet() {
  const calibrationBytes = readVerified(PATHS.calibration, EXPECTED.calibration); const calibration = JSON.parse(calibrationBytes.toString("utf8")); const al = calibration.candidates.find((item) => item.id === "AL");
  if (!al || al.scaleRelativeToRejectedProofPercent !== 60 || al.intrinsicScale !== 0.13902829 || al.rotationDegrees !== -15) throw new Error("FROZEN_CANDIDATE_AL_GEOMETRY_MISMATCH");
  const frozen = {}; for (const key of ["body", "upperArm", "forearm", "handBack", "handFront", "brush", "motionVideo", "motionClip"]) frozen[key] = readVerified(PATHS[key], EXPECTED[key]);
  const protectedBefore = Object.fromEntries(["motionVideo", "motionClip"].map((key) => [key, { sha256: sha256(frozen[key]), mtimeMs: fs.statSync(absolute(PATHS[key])).mtimeMs }]));
  const assetPackage = JSON.parse(fs.readFileSync(absolute(PATHS.assetPackage), "utf8")); if (assetPackage.approval?.state !== "APPROVED_FOR_MOTION") throw new Error("DECOMPOSITION_APPROVAL_REQUIRED");
  const motionProof = JSON.parse(fs.readFileSync(absolute(PATHS.motionProof), "utf8")); if (motionProof.approval?.state !== "REJECTED_BY_HUMAN_VISUAL_REVIEW") throw new Error("PREVIOUS_MOTION_MUST_REMAIN_REJECTED");
  const alRejection = supersedeAlApproval();
  const rejectionBody = { contractName: "HumanBrushGripGeometryRejection", schemaVersion: "1.0.0", reviewId: "human_review_helper_brush_grip_candidate_al_v1_rejection_2026_09_08", decision: REJECTION_STATE, candidateId: "AL", frozenScalePercent: 60, frozenRotationDegrees: -15, findings: alRejection.humanGripReview.findings, decompositionApprovalPreserved: true, previousMotionRemainsRejected: true, noReplacementCandidateApproved: true };
  writeIfChanged(PATHS.rejection, `${JSON.stringify({ ...rejectionBody, recordSha256: sha256(Buffer.from(JSON.stringify(rejectionBody))) }, null, 2)}\n`);
  const images = Object.fromEntries(["body", "upperArm", "forearm", "handBack", "handFront", "brush"].map((key) => [key, imageData(frozen[key])]));
  const [front, handleMaskData, headMaskData] = await Promise.all([raw(PATHS.handFront), sourceMask((y) => y >= BRUSH.handleRegionStartsAtY), sourceMask((y) => y <= BRUSH.headRegionEndsAtY)]);
  const cavity = calibration.gripCavity.pixelBounds; const candidates = []; const tiles = [];
  for (const offset of OFFSETS) {
    const candidate = { id: offset.id, scaleRelativeToRejectedProofPercent: al.scaleRelativeToRejectedProofPercent, intrinsicScale: al.intrinsicScale, rotationDegrees: al.rotationDegrees, translationRelativeToCandidateAL: { x: offset.x, y: offset.y }, handGripAnchor: al.handGripAnchor, brushHandleAnchor: { x: al.brushHandleAnchor.x + offset.x, y: al.brushHandleAnchor.y + offset.y } };
    candidate.brushHeadCenter = transformPoint({ x: 513, y: 320 }, candidate); candidate.bristleContactPoint = transformPoint({ x: 680, y: 300 }, candidate);
    const [frame, handle, head] = await Promise.all([sharp(frameSvg(images, candidate)).png({ compressionLevel: 9 }).toBuffer(), sharp(maskSvg(handleMaskData, candidate)).ensureAlpha().raw().toBuffer({ resolveWithObject: true }), sharp(maskSvg(headMaskData, candidate)).ensureAlpha().raw().toBuffer({ resolveWithObject: true })]);
    candidate.geometryChecks = analyzeMasks(handle, head, front, cavity, candidate); candidates.push(candidate);
    const close = await sharp(frame).extract({ left: CROP.left, top: CROP.top, width: CROP.width, height: CROP.height }).resize(CROP.outputWidth, CROP.outputHeight, { fit: "fill", kernel: sharp.kernel.lanczos3 }).png().toBuffer();
    const text = `${candidate.id}   translation (${offset.x >= 0 ? "+" : ""}${offset.x}, ${offset.y >= 0 ? "+" : ""}${offset.y})`;
    tiles.push(await sharp({ create: { width: CROP.outputWidth, height: CROP.outputHeight + 67, channels: 4, background: "#ffffff" } }).composite([{ input: close, left: 0, top: 0 }, { input: labelSvg(text), left: 0, top: CROP.outputHeight }]).png().toBuffer());
  }
  const tileHeight = CROP.outputHeight + 67; const sheetBytes = await sharp({ create: { width: CROP.outputWidth * 3, height: tileHeight * 3, channels: 4, background: "#d9e0e8" } }).composite(tiles.map((input, index) => ({ input, left: (index % 3) * CROP.outputWidth, top: Math.floor(index / 3) * tileHeight }))).png({ compressionLevel: 9 }).toBuffer();
  writeIfChanged(PATHS.sheet, sheetBytes);
  const protectedAfter = Object.fromEntries(["motionVideo", "motionClip"].map((key) => [key, { sha256: sha256(fs.readFileSync(absolute(PATHS[key]))), mtimeMs: fs.statSync(absolute(PATHS[key])).mtimeMs }])); if (JSON.stringify(protectedAfter) !== JSON.stringify(protectedBefore)) throw new Error("MOTION_ARTIFACT_CHANGED");
  const ranked = [...candidates].filter((item) => item.geometryChecks.handleCenterline.crossesVisibleHandOpening && item.geometryChecks.handFrontOcclusion.present && item.geometryChecks.handleVisibilityAroundOcclusion.visibleBothAboveAndBelow && item.geometryChecks.brushHeadClearOfFingers.clear && item.geometryChecks.viewerLeftHairReach.capable).sort((a, b) => a.geometryChecks.viewerLeftHairReach.distancePixels - b.geometryChecks.viewerLeftHairReach.distancePixels || b.geometryChecks.handFrontOcclusion.pixels - a.geometryChecks.handFrontOcclusion.pixels);
  const reportBody = { contractName: "TargetedBrushGripTranslationCalibration", schemaVersion: "1.0.0", scope: "STATIC_TRANSLATION_ONLY", sourceCandidate: { id: "AL", calibrationPath: PATHS.calibration, calibrationSha256: EXPECTED.calibration, rejectionState: REJECTION_STATE }, frozenGeometry: { scalePercent: 60, intrinsicScale: al.intrinsicScale, rotationDegrees: -15 }, offsets: OFFSETS, candidateCount: candidates.length, candidates, programmaticRecommendation: { candidateId: ranked[0]?.id || null, automaticallyApproved: false, humanReviewAuthoritative: true }, output: { path: PATHS.sheet, width: CROP.outputWidth * 3, height: tileHeight * 3, sha256: sha256(sheetBytes) }, integrity: { brushSha256: EXPECTED.brush, handBackSha256: EXPECTED.handBack, handFrontSha256: EXPECTED.handFront, previousMotionVideoSha256: EXPECTED.motionVideo, motionActionClipSha256: EXPECTED.motionClip }, approval: { selectedCandidateId: null, state: "AWAITING_HUMAN_TARGETED_GRIP_REVIEW", decompositionAssetsRemainApproved: true, previousMotionRemainsRejected: true }, execution: { motionGenerated: false, providerCalls: 0, openAiCalls: 0, artworkGenerated: false, productionIntegrationChanged: false }, humanReviewRequired: true };
  const report = { ...reportBody, reportSha256: sha256(Buffer.from(JSON.stringify(reportBody))) }; writeIfChanged(PATHS.report, `${JSON.stringify(report, null, 2)}\n`); return report;
}

async function main() { process.stdout.write(`${JSON.stringify(await buildTargetedBrushGripTranslationSheet(), null, 2)}\n`); }
if (require.main === module) main().catch((error) => { console.error(error.stack || error); process.exit(1); });
module.exports = { REJECTION_STATE, OFFSETS, PATHS, EXPECTED, buildTargetedBrushGripTranslationSheet };
