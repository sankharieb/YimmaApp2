"use strict";

const crypto = require("crypto");
const fs = require("fs");
const path = require("path");
const sharp = require("sharp");

const ROOT = path.resolve(__dirname, "..");
const OUTPUT_ROOT = "data/motion-assets/previews/helper_brush_grip_calibration_v1";
const PATHS = Object.freeze({
  body: "assets/learners/generic_stylized_child_v1/motion-layers/brush_hair_downward_stroke_v1/body_base.png",
  upperArm: "assets/learners/generic_stylized_child_v1/motion-layers/brush_hair_downward_stroke_v1/right_upper_arm_static.png",
  forearm: "assets/learners/generic_stylized_child_v1/motion-layers/brush_hair_downward_stroke_v1/right_forearm.png",
  handBack: "assets/learners/generic_stylized_child_v1/interaction-layers/right_hand_grip_ready_near_head_v1/hand_back.png",
  handFront: "assets/learners/generic_stylized_child_v1/interaction-layers/right_hand_grip_ready_near_head_v1/hand_front.png",
  brush: "assets/environments/hygiene/object_hair_brush_v2.png",
  primitive: "data/character-interaction-primitives/learner_right_hand_grip_ready_near_head_v1.layers.json",
  assetPackage: "data/motion-assets/helper_brush_hair_option_a_v1.motion-asset-package.json",
  motionProof: "data/motion-assets/helper_brush_hair_option_a_v1.motion-proof.json",
  motionClip: "data/motion-assets/helper_brush_hair_option_a_v1.motion-action-clip.json",
  motionVideo: "data/motion-assets/previews/helper_brush_hair_option_a_v1/brush_stroke_motion_proof.mp4",
  rejection: "data/human-review/reviews/helper_brush_hair_option_a_v1.motion-proof.rejection.json",
  calibration: "data/motion-assets/helper_brush_grip_calibration_v1.json",
  sheet: `${OUTPUT_ROOT}/brush_grip_calibration_sheet.png`,
  closeupSheet: `${OUTPUT_ROOT}/brush_grip_closeup_sheet.png`,
});

const EXPECTED = Object.freeze({
  body: "2618565f0417a8d7e5e4e42f10b531869634f355edeee292d19749a2e709a54e",
  upperArm: "7e823d2d276532a6b6b3c29a8cc1b5fce2747c1ba30eb13011a6649b61d78116",
  forearm: "295ee6fe09b783d7e3957d5816a21ffcdb7db3864bf94024bbf4997ae51a803e",
  handBack: "cfec3165256c42ac26855f3a0d095ae240802072ed088e9af28a7640cc2d9cad",
  handFront: "162924646c26ca2f4676f6ba684d38662dceb906aa20ee417a6d31eb5bf90398",
  brush: "d0743aac207f1535ed32f039e581a1c89583addfa2003bc19531752407b4d819",
  motionVideo: "5f67cd055779fe20d0f1ebf54a70e60486d6168b6cb7ce96c4c3605230bb2db8",
  motionClip: "bdc2c9e74e50b8e793c79e1b329fda81b7ec18a8e0b677323e23d36bca4bb51f",
});

const CANVAS = Object.freeze({ width: 1024, height: 1536 });
const BRUSH = Object.freeze({
  width: 1024,
  height: 1024,
  handleAnchor: { x: 513, y: 850 },
  headCenter: { x: 513, y: 320 },
  bristleContact: { x: 680, y: 300 },
  handleRegionStartsAtY: 560,
});
const SCALE_PERCENTAGES = Object.freeze([35, 40, 45, 50, 55, 60]);
const ROTATIONS = Object.freeze([-45, -30, -15, 0, 15, 30, 45]);
const TRANSLATIONS = Object.freeze([{ x: -6, y: 4 }, { x: 0, y: 0 }, { x: 6, y: -4 }]);

function absolute(relativePath) { return path.join(ROOT, relativePath); }
function sha256(value) { return crypto.createHash("sha256").update(value).digest("hex"); }
function round(value, places = 4) { const scale = 10 ** places; return Math.round(value * scale) / scale; }
function writeIfChanged(relativePath, value) {
  const target = absolute(relativePath);
  const bytes = Buffer.isBuffer(value) ? value : Buffer.from(value);
  fs.mkdirSync(path.dirname(target), { recursive: true });
  if (fs.existsSync(target) && fs.readFileSync(target).equals(bytes)) return false;
  fs.writeFileSync(target, bytes);
  return true;
}
function readVerified(relativePath, expectedSha) {
  const bytes = fs.readFileSync(absolute(relativePath));
  const actual = sha256(bytes);
  if (actual !== expectedSha) throw new Error(`FROZEN_ASSET_SHA_MISMATCH:${relativePath}:${actual}`);
  return bytes;
}
function esc(value) { return value.replace(/&/g, "&amp;").replace(/"/g, "&quot;"); }
function imageData(bytes) { return `data:image/png;base64,${bytes.toString("base64")}`; }
function candidateLabel(index) {
  let value = index + 1; let label = "";
  while (value > 0) { value -= 1; label = String.fromCharCode(65 + (value % 26)) + label; value = Math.floor(value / 26); }
  return label;
}
function transformPoint(point, candidate) {
  const radians = candidate.rotationDegrees * Math.PI / 180;
  const dx = (point.x - BRUSH.handleAnchor.x) * candidate.intrinsicScale;
  const dy = (point.y - BRUSH.handleAnchor.y) * candidate.intrinsicScale;
  return {
    x: round(candidate.brushHandleAnchor.x + dx * Math.cos(radians) - dy * Math.sin(radians)),
    y: round(candidate.brushHandleAnchor.y + dx * Math.sin(radians) + dy * Math.cos(radians)),
  };
}
function transformFor(candidate) {
  return `translate(${candidate.brushHandleAnchor.x} ${candidate.brushHandleAnchor.y}) rotate(${candidate.rotationDegrees}) scale(${candidate.intrinsicScale}) translate(${-BRUSH.handleAnchor.x} ${-BRUSH.handleAnchor.y})`;
}
function frameSvg(images, candidate) {
  return Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="1024" height="1536" viewBox="0 0 1024 1536"><rect width="1024" height="1536" fill="#eef2f5"/><image width="1024" height="1536" href="${esc(images.upperArm)}"/><image width="1024" height="1536" href="${esc(images.body)}"/><image width="1024" height="1536" href="${esc(images.forearm)}"/><image width="1024" height="1536" href="${esc(images.handBack)}"/><image width="1024" height="1024" href="${esc(images.brush)}" transform="${transformFor(candidate)}"/><image width="1024" height="1536" href="${esc(images.handFront)}"/></svg>`);
}
function handleSvg(handleMaskData, candidate) {
  return Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="1024" height="1536" viewBox="0 0 1024 1536"><image width="1024" height="1024" href="${esc(handleMaskData)}" transform="${transformFor(candidate)}"/></svg>`);
}
function labelSvg(width, height, line1, line2) {
  return Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}"><rect width="100%" height="100%" fill="#ffffff"/><text x="12" y="22" font-family="Arial, sans-serif" font-weight="700" font-size="18" fill="#182230">${line1}</text><text x="12" y="43" font-family="Arial, sans-serif" font-size="13" fill="#475467">${line2}</text></svg>`);
}
async function rawRgba(relativePath) { return sharp(absolute(relativePath)).ensureAlpha().raw().toBuffer({ resolveWithObject: true }); }
function alphaAt(raw, x, y) { return raw.data[(y * raw.info.width + x) * raw.info.channels + 3]; }
function overlapMetrics(handleRaw, backRaw, frontRaw, cavity) {
  let handlePixels = 0; let handBackOverlapPixels = 0; let handFrontOcclusionPixels = 0; let handlePixelsInsideGripCavity = 0;
  for (let y = 0; y < CANVAS.height; y += 1) for (let x = 0; x < CANVAS.width; x += 1) {
    if (alphaAt(handleRaw, x, y) <= 8) continue;
    handlePixels += 1;
    if (alphaAt(backRaw, x, y) > 8) handBackOverlapPixels += 1;
    if (alphaAt(frontRaw, x, y) > 8) handFrontOcclusionPixels += 1;
    if (x >= cavity.x && x < cavity.x + cavity.width && y >= cavity.y && y < cavity.y + cavity.height) handlePixelsInsideGripCavity += 1;
  }
  return { handlePixels, handlePixelsInsideGripCavity, handBackOverlapPixels, handFrontOcclusionPixels, frontOcclusionFraction: round(handFrontOcclusionPixels / Math.max(1, handlePixels), 6) };
}
function recalculateGripCavity(primitive, backRaw, frontRaw) {
  const declared = primitive.emptyHandleChannel.normalizedBounds;
  const bounds = {
    x: Math.round(declared.x * CANVAS.width), y: Math.round(declared.y * CANVAS.height),
    width: Math.round(declared.width * CANVAS.width), height: Math.round(declared.height * CANVAS.height),
  };
  let transparentPixels = 0;
  for (let y = bounds.y; y < bounds.y + bounds.height; y += 1) for (let x = bounds.x; x < bounds.x + bounds.width; x += 1) {
    if (alphaAt(backRaw, x, y) <= 8 && alphaAt(frontRaw, x, y) <= 8) transparentPixels += 1;
  }
  const center = { x: bounds.x + bounds.width / 2, y: bounds.y + bounds.height / 2 };
  return {
    source: "RECALCULATED_FROM_HAND_BACK_PLUS_HAND_FRONT_ALPHA",
    alphaThreshold: 8,
    pixelBounds: bounds,
    normalizedBounds: declared,
    transparentPixels,
    totalPixels: bounds.width * bounds.height,
    transparentFraction: round(transparentPixels / (bounds.width * bounds.height), 6),
    visualCenterline: { start: { x: bounds.x + 8, y: bounds.y + bounds.height - 2 }, end: { x: bounds.x + bounds.width - 8, y: bounds.y + 2 }, center },
    gripAnchor: center,
    interpretation: "Transparent channel is open; physical grip must be judged by handle pixels entering this channel plus nonzero hand_front occlusion at its boundary.",
  };
}
async function createHandleMask() {
  const { data, info } = await rawRgba(PATHS.brush);
  const mask = Buffer.from(data);
  for (let y = 0; y < info.height; y += 1) for (let x = 0; x < info.width; x += 1) {
    const offset = (y * info.width + x) * info.channels;
    if (y < BRUSH.handleRegionStartsAtY) mask[offset + 3] = 0;
    else { mask[offset] = 255; mask[offset + 1] = 255; mask[offset + 2] = 255; }
  }
  return imageData(await sharp(mask, { raw: info }).png().toBuffer());
}
async function buildSheet(tiles, columns, tileWidth, tileHeight, targetPath) {
  const rows = Math.ceil(tiles.length / columns);
  const sheet = sharp({ create: { width: columns * tileWidth, height: rows * tileHeight, channels: 4, background: { r: 217, g: 224, b: 232, alpha: 1 } } });
  const composites = tiles.map((input, index) => ({ input, left: (index % columns) * tileWidth, top: Math.floor(index / columns) * tileHeight }));
  const bytes = await sheet.composite(composites).png({ compressionLevel: 9 }).toBuffer();
  writeIfChanged(targetPath, bytes);
  return { path: targetPath, width: columns * tileWidth, height: rows * tileHeight, sha256: sha256(bytes) };
}
function updateRejectedMotionProof() {
  const report = JSON.parse(fs.readFileSync(absolute(PATHS.motionProof), "utf8"));
  report.approval = { ...report.approval, motionVisuallyApproved: false, productionRuntimeApproved: false, state: "REJECTED_BY_HUMAN_VISUAL_REVIEW" };
  report.humanVisualReview = {
    decision: "REJECTED",
    reasonCodes: ["BRUSH_HANDLE_NOT_VISUALLY_INSIDE_GRIP", "BRUSH_APPEARS_FLOATING", "BRUSH_SCALE_OVERSIZED"],
    scope: "MOTION_PROOF_AND_BRUSH_ATTACHMENT_GEOMETRY_ONLY",
    decompositionAssetApprovalPreserved: true,
  };
  delete report.reportSha256;
  report.reportSha256 = sha256(Buffer.from(JSON.stringify(report)));
  writeIfChanged(PATHS.motionProof, `${JSON.stringify(report, null, 2)}\n`);
  return report;
}

async function buildHelperBrushGripCalibration() {
  const frozenBytes = {};
  for (const key of ["body", "upperArm", "forearm", "handBack", "handFront", "brush", "motionVideo", "motionClip"]) frozenBytes[key] = readVerified(PATHS[key], EXPECTED[key]);
  const frozenBefore = Object.fromEntries(["body", "upperArm", "forearm", "handBack", "handFront", "brush", "motionVideo", "motionClip"].map((key) => [key, { path: PATHS[key], sha256: sha256(frozenBytes[key]), size: frozenBytes[key].length }]));
  const assetPackage = JSON.parse(fs.readFileSync(absolute(PATHS.assetPackage), "utf8"));
  if (assetPackage.approval?.state !== "APPROVED_FOR_MOTION" || assetPackage.approval?.humanApproved !== true) throw new Error("APPROVED_DECOMPOSITION_ASSET_PACKAGE_REQUIRED");
  const primitive = JSON.parse(fs.readFileSync(absolute(PATHS.primitive), "utf8"));
  const [backRaw, frontRaw] = await Promise.all([rawRgba(PATHS.handBack), rawRgba(PATHS.handFront)]);
  const cavity = recalculateGripCavity(primitive, backRaw, frontRaw);
  const handleMaskData = await createHandleMask();
  const images = { upperArm: imageData(frozenBytes.upperArm), body: imageData(frozenBytes.body), forearm: imageData(frozenBytes.forearm), handBack: imageData(frozenBytes.handBack), handFront: imageData(frozenBytes.handFront), brush: imageData(frozenBytes.brush) };
  const rejectedProofScale = Math.hypot(369 - 300, 200 - 314) / Math.hypot(680 - 512, 300 - 850);
  const candidates = [];
  const fullTiles = []; const closeupTiles = [];
  let index = 0;
  for (const scalePercent of SCALE_PERCENTAGES) for (const rotationDegrees of ROTATIONS) {
    const translation = TRANSLATIONS[index % TRANSLATIONS.length];
    const candidate = {
      id: candidateLabel(index), scaleRelativeToRejectedProofPercent: scalePercent,
      intrinsicScale: round(rejectedProofScale * scalePercent / 100, 8), rotationDegrees,
      rendererRotationConvention: "SVG_POSITIVE_DEGREES_ROTATE_CLOCKWISE_IN_TOP_LEFT_Y_DOWN_COORDINATES",
      handGripAnchor: { x: cavity.gripAnchor.x, y: cavity.gripAnchor.y }, translation,
      brushHandleAnchor: { x: cavity.gripAnchor.x + translation.x, y: cavity.gripAnchor.y + translation.y },
    };
    candidate.brushHeadCenter = transformPoint(BRUSH.headCenter, candidate);
    candidate.bristleContactPoint = transformPoint(BRUSH.bristleContact, candidate);
    const [frame, handleRaw] = await Promise.all([
      sharp(frameSvg(images, candidate)).png({ compressionLevel: 9 }).toBuffer(),
      sharp(handleSvg(handleMaskData, candidate)).ensureAlpha().raw().toBuffer({ resolveWithObject: true }),
    ]);
    candidate.metrics = overlapMetrics(handleRaw, backRaw, frontRaw, cavity.pixelBounds);
    candidates.push(candidate);
    const label1 = `${candidate.id}  ${scalePercent}%  ${rotationDegrees >= 0 ? "+" : ""}${rotationDegrees} deg`;
    const label2 = `offset (${translation.x >= 0 ? "+" : ""}${translation.x},${translation.y >= 0 ? "+" : ""}${translation.y})  front ${candidate.metrics.handFrontOcclusionPixels}px`;
    const fullImage = await sharp(frame).resize(280, 420, { fit: "contain", background: "#eef2f5" }).png().toBuffer();
    fullTiles.push(await sharp({ create: { width: 280, height: 474, channels: 4, background: "#ffffff" } }).composite([{ input: fullImage, left: 0, top: 0 }, { input: labelSvg(280, 54, label1, label2), left: 0, top: 420 }]).png().toBuffer());
    const close = await sharp(frame).extract({ left: 150, top: 40, width: 520, height: 620 }).resize(300, 358, { fit: "cover" }).png().toBuffer();
    closeupTiles.push(await sharp({ create: { width: 300, height: 412, channels: 4, background: "#ffffff" } }).composite([{ input: close, left: 0, top: 0 }, { input: labelSvg(300, 54, label1, label2), left: 0, top: 358 }]).png().toBuffer());
    index += 1;
  }
  const ranked = [...candidates].sort((left, right) => {
    const score = (item) => {
      const contactDistance = Math.hypot(item.bristleContactPoint.x - 340, item.bristleContactPoint.y - 250);
      return item.metrics.handFrontOcclusionPixels * 2
        + item.metrics.handlePixelsInsideGripCavity
        - contactDistance * 14
        + (item.rotationDegrees >= 0 && item.rotationDegrees <= 30 ? 120 : 0);
    };
    return score(right) - score(left);
  });
  const recommendedCandidateId = ranked[0].id;
  const [sheet, closeupSheet] = await Promise.all([
    buildSheet(fullTiles, 7, 280, 474, PATHS.sheet),
    buildSheet(closeupTiles, 7, 300, 412, PATHS.closeupSheet),
  ]);
  const rejectedProof = updateRejectedMotionProof();
  const rejectionBody = {
    contractName: "HumanMotionProofRejection", schemaVersion: "1.0.0", reviewId: "human_review_helper_brush_hair_option_a_v1_motion_proof_rejection_2026_09_07",
    subject: { motionProofPath: PATHS.motionProof, motionVideoPath: PATHS.motionVideo, motionVideoSha256: EXPECTED.motionVideo },
    decision: "REJECTED_BY_HUMAN_VISUAL_REVIEW",
    findings: ["Brush handle does not appear physically held by the C-shaped hand.", "Mathematical anchor agreement did not produce correct visual attachment.", "Brush is oversized relative to the helper hand and head."],
    scope: { motionProofRejected: true, brushAttachmentGeometryRejected: true, decompositionAssetsRevoked: false, motionActionClipApprovalChanged: false },
    nextGate: "HUMAN_VISUAL_REVIEW_OF_STATIC_BRUSH_GRIP_CALIBRATION",
  };
  writeIfChanged(PATHS.rejection, `${JSON.stringify({ ...rejectionBody, recordSha256: sha256(Buffer.from(JSON.stringify(rejectionBody))) }, null, 2)}\n`);
  const frozenAfter = Object.fromEntries(Object.keys(frozenBefore).map((key) => [key, { ...frozenBefore[key], sha256After: sha256(fs.readFileSync(absolute(PATHS[key]))), unchanged: sha256(fs.readFileSync(absolute(PATHS[key]))) === frozenBefore[key].sha256 }]));
  const calibrationBody = {
    contractName: "HelperBrushGripStaticCalibration", schemaVersion: "1.0.0", scope: "STATIC_CALIBRATION_ONLY",
    rejectedMotionReview: { state: rejectedProof.approval.state, rejectionRecordPath: PATHS.rejection },
    constraints: { frozenHelperPose: true, onlyBrushGeometryVaries: true, drawOrder: ["right_upper_arm_static", "body_base", "right_forearm", "hand_back", "object_hair_brush_v2", "hand_front"], motionRegenerated: false, providerCalls: 0, artworkGenerated: false, runtimeChanged: false },
    frozenInputs: frozenAfter, decompositionApproval: { state: assetPackage.approval.state, preserved: true, productionRuntimeApproved: assetPackage.approval.productionRuntimeApproved },
    gripCavity: cavity,
    brushGeometry: { sourceHandleAnchor: BRUSH.handleAnchor, sourceHeadCenter: BRUSH.headCenter, sourceBristleContactPoint: BRUSH.bristleContact, handleMaskRule: `source y >= ${BRUSH.handleRegionStartsAtY}`, rejectedProofIntrinsicScale: round(rejectedProofScale, 8), scalePercentages: SCALE_PERCENTAGES, rotationsDegrees: ROTATIONS, translationsPixels: TRANSLATIONS, rotationConvention: "Positive SVG degrees are clockwise because canvas y increases downward." },
    candidateCount: candidates.length, candidates, programmaticRecommendation: { candidateId: recommendedCandidateId, automaticallyApproved: false, limitation: "Alpha overlap ranks physical plausibility but human visual review is authoritative." },
    outputs: { calibrationSheet: sheet, closeupSheet }, humanReviewRequired: true,
  };
  const calibration = { ...calibrationBody, reportSha256: sha256(Buffer.from(JSON.stringify(calibrationBody))) };
  writeIfChanged(PATHS.calibration, `${JSON.stringify(calibration, null, 2)}\n`);
  return calibration;
}

async function main() { process.stdout.write(`${JSON.stringify(await buildHelperBrushGripCalibration(), null, 2)}\n`); }
if (require.main === module) main().catch((error) => { console.error(error.stack || error); process.exit(1); });
module.exports = { PATHS, EXPECTED, SCALE_PERCENTAGES, ROTATIONS, TRANSLATIONS, buildHelperBrushGripCalibration };
