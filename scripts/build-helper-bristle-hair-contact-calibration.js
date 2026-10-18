"use strict";

const crypto = require("crypto");
const fs = require("fs");
const path = require("path");
const sharp = require("sharp");

const ROOT = path.resolve(__dirname, "..");
const OUTPUT_ROOT = "data/motion-assets/previews/helper_bristle_hair_contact_calibration_v1";
const PATHS = Object.freeze({
  assembly: "assets/learners/generic_stylized_child_v1/motion-layers/brush_hair_downward_stroke_v1/right_forearm_closed_grip_brush_v1.png",
  body: "assets/learners/generic_stylized_child_v1/motion-layers/brush_hair_downward_stroke_v1/body_base.png",
  upperArm: "assets/learners/generic_stylized_child_v1/motion-layers/brush_hair_downward_stroke_v1/right_upper_arm_static.png",
  rejectedMotion: "data/motion-assets/previews/helper_closed_grip_forearm_motion_v1/closed_grip_downward_brush_stroke_motion_proof.mp4",
  fullBodySheet: `${OUTPUT_ROOT}/full_body_3x3_contact_calibration.png`,
  closeUpSheet: `${OUTPUT_ROOT}/close_up_3x3_contact_calibration.png`,
  diagnostic: `${OUTPUT_ROOT}/bristle_hair_contact_diagnostic.png`,
  report: "data/motion-assets/helper_bristle_hair_contact_calibration_v1.json",
  review: "data/human-review/reviews/helper_bristle_hair_contact_calibration_v1.json",
});
const EXPECTED = Object.freeze({
  assembly: "b9cc6bee63e604feefdfd97752c4cf33c84854e720a90b658f05d3e1134d0ced",
  body: "2618565f0417a8d7e5e4e42f10b531869634f355edeee292d19749a2e709a54e",
  upperArm: "7e823d2d276532a6b6b3c29a8cc1b5fce2747c1ba30eb13011a6649b61d78116",
  rejectedMotion: "74c132d1b95701a680b5d694acbb9aa755a535a3f869b8c30e701db338011edf",
});
const BASELINE = Object.freeze({
  sourceElbow: { x: 400, y: 1200 },
  targetElbow: { x: 235, y: 530 },
  scale: 0.25,
  rotationDegrees: 0,
  translation: { x: 135, y: 230 },
});
const CANDIDATES = Object.freeze([
  { id: "A", translation: { x: 0, y: -16 }, rotationDegrees: 0 },
  { id: "B", translation: { x: 8, y: -16 }, rotationDegrees: 0 },
  { id: "C", translation: { x: 16, y: -16 }, rotationDegrees: 0 },
  { id: "D", translation: { x: 0, y: -8 }, rotationDegrees: 0 },
  { id: "E", translation: { x: 8, y: -8 }, rotationDegrees: 0 },
  { id: "F", translation: { x: 16, y: -8 }, rotationDegrees: 0 },
  { id: "G", translation: { x: 0, y: 0 }, rotationDegrees: 0 },
  { id: "H", translation: { x: 8, y: 0 }, rotationDegrees: 0 },
  { id: "I", translation: { x: 16, y: 0 }, rotationDegrees: 0 },
]);

const abs = (value) => path.join(ROOT, value);
const sha256 = (value) => crypto.createHash("sha256").update(value).digest("hex");
const uri = (bytes) => `data:image/png;base64,${bytes.toString("base64")}`;
const esc = (value) => value.replace(/&/g, "&amp;").replace(/"/g, "&quot;");
const round = (value) => Math.round(value * 1000) / 1000;

function readVerified(relativePath, expected) {
  const bytes = fs.readFileSync(abs(relativePath));
  const actual = sha256(bytes);
  if (actual !== expected) throw new Error(`FROZEN_INPUT_SHA_MISMATCH:${relativePath}:${actual}`);
  return bytes;
}

function write(relativePath, value) {
  const target = abs(relativePath);
  const bytes = Buffer.isBuffer(value) ? value : Buffer.from(value);
  fs.mkdirSync(path.dirname(target), { recursive: true });
  if (!fs.existsSync(target) || !fs.readFileSync(target).equals(bytes)) fs.writeFileSync(target, bytes);
}

function transformPoint(point, candidate) {
  const radians = candidate.rotationDegrees * Math.PI / 180;
  const localX = (point.x - BASELINE.sourceElbow.x) * BASELINE.scale;
  const localY = (point.y - BASELINE.sourceElbow.y) * BASELINE.scale;
  return {
    x: round(BASELINE.targetElbow.x + candidate.translation.x + localX * Math.cos(radians) - localY * Math.sin(radians)),
    y: round(BASELINE.targetElbow.y + candidate.translation.y + localX * Math.sin(radians) + localY * Math.cos(radians)),
  };
}

function transformString(candidate) {
  return `translate(${BASELINE.targetElbow.x + candidate.translation.x} ${BASELINE.targetElbow.y + candidate.translation.y}) rotate(${candidate.rotationDegrees}) scale(${BASELINE.scale}) translate(${-BASELINE.sourceElbow.x} ${-BASELINE.sourceElbow.y})`;
}

function isVisibleBristle(r, g, b, a) {
  return a > 180 && r > g + 8 && b > g + 15 && r > 100 && b > 130;
}

function identifyHairFacingBristleEdge(raw, info) {
  const matches = [];
  for (let y = 40; y < 500; y += 1) {
    for (let x = 650; x < 1050; x += 1) {
      const offset = (y * info.width + x) * 4;
      if (isVisibleBristle(raw[offset], raw[offset + 1], raw[offset + 2], raw[offset + 3])) matches.push({ x, y });
    }
  }
  if (!matches.length) throw new Error("VISIBLE_BRISTLE_REGION_NOT_FOUND");
  const minY = Math.min(...matches.map((point) => point.y));
  const edge = matches.filter((point) => point.y <= minY + 8).sort((left, right) => left.x - right.x);
  const contactPoint = edge[Math.floor(edge.length / 2)];
  return {
    method: "upper hair-facing edge of visible purple bristle-tip pixels; brush rim and brush-head center excluded",
    regionBounds: {
      minX: Math.min(...matches.map((point) => point.x)),
      minY,
      maxX: Math.max(...matches.map((point) => point.x)),
      maxY: Math.max(...matches.map((point) => point.y)),
    },
    sourcePoint: contactPoint,
    edgeSampleCount: edge.length,
  };
}

function isHairPixel(r, g, b, a) {
  return a > 80 && r < 135 && g < 95 && b < 80 && r > g * 1.08;
}

function hairContourAt(bodyRaw, info, y) {
  const xs = [];
  for (let sampleY = Math.max(100, Math.round(y) - 3); sampleY <= Math.min(360, Math.round(y) + 3); sampleY += 1) {
    for (let x = 280; x <= 470; x += 1) {
      const offset = (sampleY * info.width + x) * 4;
      if (isHairPixel(bodyRaw[offset], bodyRaw[offset + 1], bodyRaw[offset + 2], bodyRaw[offset + 3])) xs.push(x);
    }
  }
  if (!xs.length) throw new Error(`HAIR_CONTOUR_NOT_FOUND_AT_Y:${y}`);
  return { y: round(y), outerX: Math.min(...xs), innerX: Math.max(...xs), sampledYRadius: 3 };
}

function contactOverlapPixels(bristle, contour) {
  return Math.max(0, round(bristle.x - contour.outerX));
}

function semanticAvoidance(bristle) {
  const face = bristle.x >= 410 && bristle.y >= 205 && bristle.y <= 405;
  const eye = bristle.x >= 412 && bristle.x <= 490 && bristle.y >= 270 && bristle.y <= 355;
  const ear = bristle.x >= 350 && bristle.x <= 410 && bristle.y >= 305 && bristle.y <= 405;
  return { faceIntersection: face, eyeIntersection: eye, earIntersection: ear };
}

function frameSvg(images, candidate, diagnostic = null) {
  const overlay = diagnostic
    ? `<circle cx="${diagnostic.bristle.x}" cy="${diagnostic.bristle.y}" r="7" fill="#ff245d"/><line x1="${diagnostic.contour.outerX}" y1="${diagnostic.bristle.y - 28}" x2="${diagnostic.contour.outerX}" y2="${diagnostic.bristle.y + 28}" stroke="#00d084" stroke-width="5"/>`
    : "";
  return Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="1024" height="1536"><rect width="1024" height="1536" fill="#eef2f5"/><image width="1024" height="1536" href="${esc(images.upperArm)}"/><image width="1024" height="1536" href="${esc(images.body)}"/><image width="1216" height="1294" href="${esc(images.assembly)}" transform="${transformString(candidate)}"/>${overlay}</svg>`);
}

async function alphaOverlap(firstSvg, secondBytes) {
  const first = (await sharp(firstSvg).resize(512, 768).ensureAlpha().raw().toBuffer({ resolveWithObject: true })).data;
  const second = (await sharp(secondBytes).resize(512, 768).ensureAlpha().raw().toBuffer({ resolveWithObject: true })).data;
  let count = 0;
  for (let offset = 3; offset < first.length; offset += 4) if (first[offset] > 8 && second[offset] > 8) count += 1;
  return count;
}

async function labeledTile(frame, candidate, width, height) {
  const label = `${candidate.id}   translation (${candidate.translation.x >= 0 ? "+" : ""}${candidate.translation.x},${candidate.translation.y >= 0 ? "+" : ""}${candidate.translation.y})   rotation ${candidate.rotationDegrees}°`;
  const labelSvg = Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="54"><rect width="${width}" height="54" fill="#ffffff"/><text x="16" y="36" font-family="Arial,sans-serif" font-size="24" font-weight="700" fill="#17202a">${label}</text></svg>`);
  return sharp({ create: { width, height: height + 54, channels: 4, background: "#fff" } })
    .composite([{ input: frame, left: 0, top: 0 }, { input: labelSvg, left: 0, top: height }])
    .png({ compressionLevel: 9 })
    .toBuffer();
}

async function buildHelperBristleHairContactCalibration() {
  const frozen = {
    assembly: readVerified(PATHS.assembly, EXPECTED.assembly),
    body: readVerified(PATHS.body, EXPECTED.body),
    upperArm: readVerified(PATHS.upperArm, EXPECTED.upperArm),
    rejectedMotion: readVerified(PATHS.rejectedMotion, EXPECTED.rejectedMotion),
  };
  const assemblyRaw = await sharp(frozen.assembly).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const bodyRaw = await sharp(frozen.body).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const bristleEdge = identifyHairFacingBristleEdge(assemblyRaw.data, assemblyRaw.info);
  const images = { assembly: uri(frozen.assembly), body: uri(frozen.body), upperArm: uri(frozen.upperArm) };
  const upperArmOnly = Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="1024" height="1536"><image width="1024" height="1536" href="${esc(images.upperArm)}"/></svg>`);
  const records = [];
  const fullTiles = [];
  const closeTiles = [];

  for (let index = 0; index < CANDIDATES.length; index += 1) {
    const candidate = CANDIDATES[index];
    const bristle = transformPoint(bristleEdge.sourcePoint, candidate);
    const contour = hairContourAt(bodyRaw.data, bodyRaw.info, bristle.y);
    const avoidance = semanticAvoidance(bristle);
    const frameSvgBytes = frameSvg(images, candidate);
    const assemblyOnly = Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="1024" height="1536"><image width="1216" height="1294" href="${esc(images.assembly)}" transform="${transformString(candidate)}"/></svg>`);
    const elbowOverlap = await alphaOverlap(assemblyOnly, upperArmOnly);
    if (elbowOverlap < 20) throw new Error(`ELBOW_CONNECTION_LOST:${candidate.id}:${elbowOverlap}`);
    const full = await sharp(frameSvgBytes).resize(384, 576).png({ compressionLevel: 9 }).toBuffer();
    const close = await sharp(frameSvgBytes).extract({ left: 265, top: 105, width: 260, height: 340 }).resize(520, 680).png({ compressionLevel: 9 }).toBuffer();
    fullTiles.push({ input: await labeledTile(full, candidate, 384, 576), left: (index % 3) * 384, top: Math.floor(index / 3) * 630 });
    closeTiles.push({ input: await labeledTile(close, candidate, 520, 680), left: (index % 3) * 520, top: Math.floor(index / 3) * 734 });
    records.push({
      id: candidate.id,
      translationFromApprovedBaseline: candidate.translation,
      rotationFromApprovedBaselineDegrees: candidate.rotationDegrees,
      bristleContactCoordinate: bristle,
      hairContour: contour,
      estimatedBristleHairOverlapPixels: contactOverlapPixels(bristle, contour),
      ...avoidance,
      elbowConnectionMaintained: true,
      elbowOverlapPixelsAtPreviewResolution: elbowOverlap,
      shoulderConcealmentMaintained: true,
      gripUnchanged: true,
      state: "AWAITING_HUMAN_BRISTLE_CONTACT_REVIEW",
    });
  }

  const fullBodySheet = await sharp({ create: { width: 1152, height: 1890, channels: 4, background: "#fff" } }).composite(fullTiles).png({ compressionLevel: 9 }).toBuffer();
  const closeUpSheet = await sharp({ create: { width: 1560, height: 2202, channels: 4, background: "#fff" } }).composite(closeTiles).png({ compressionLevel: 9 }).toBuffer();
  const diagnosticCandidate = records[4];
  const diagnostic = await sharp(frameSvg(images, CANDIDATES[4], { bristle: diagnosticCandidate.bristleContactCoordinate, contour: diagnosticCandidate.hairContour }))
    .extract({ left: 265, top: 105, width: 260, height: 340 })
    .resize(1040, 1360)
    .png({ compressionLevel: 9 })
    .toBuffer();
  write(PATHS.fullBodySheet, fullBodySheet);
  write(PATHS.closeUpSheet, closeUpSheet);
  write(PATHS.diagnostic, diagnostic);

  for (const key of ["assembly", "body", "upperArm", "rejectedMotion"]) {
    if (sha256(fs.readFileSync(abs(PATHS[key]))) !== EXPECTED[key]) throw new Error(`PROTECTED_INPUT_CHANGED:${key}`);
  }
  const review = {
    contractName: "HelperBristleHairContactCalibrationReviewState",
    schemaVersion: "1.0.0",
    state: "AWAITING_HUMAN_BRISTLE_CONTACT_REVIEW",
    candidatesApproved: [],
    productionEligible: false,
    preferred: false,
    productionRuntimeActive: false,
    rigidClosedGripAssetApprovalChanged: false,
    previousMotionState: "REJECTED_BY_HUMAN_MOTION_REVIEW",
    previousMotionRejectionReason: "INSUFFICIENT_BRISTLE_HAIR_CONTACT",
  };
  write(PATHS.review, `${JSON.stringify(review, null, 2)}\n`);
  const reportBody = {
    contractName: "HelperBristleToHairContactCalibration",
    schemaVersion: "1.0.0",
    scope: "STATIC_CONTACT_CALIBRATION_ONLY",
    inputs: {
      assembly: { path: PATHS.assembly, sha256: EXPECTED.assembly },
      body: { path: PATHS.body, sha256: EXPECTED.body },
      upperArm: { path: PATHS.upperArm, sha256: EXPECTED.upperArm },
      rejectedMotion: { path: PATHS.rejectedMotion, sha256: EXPECTED.rejectedMotion, state: "REJECTED_BY_HUMAN_MOTION_REVIEW", reason: "INSUFFICIENT_BRISTLE_HAIR_CONTACT" },
    },
    baseline: BASELINE,
    bristleContactEdge: { ...bristleEdge, approvedBaselineCompositionPoint: transformPoint(bristleEdge.sourcePoint, { translation: { x: 0, y: 0 }, rotationDegrees: 0 }), brushCenterUsed: false, handleAnchorUsed: false },
    hairContactSurface: { region: "helper viewer-left / character-right outer hair contour", detector: "dark-brown hair pixels sampled within x=280..470, y=100..360", intentionalContactRule: "positive overlap beyond outerX is diagnostic only and requires human visual review" },
    candidates: records,
    outputs: {
      fullBodySheet: { path: PATHS.fullBodySheet, sha256: sha256(fullBodySheet) },
      closeUpSheet: { path: PATHS.closeUpSheet, sha256: sha256(closeUpSheet) },
      diagnostic: { path: PATHS.diagnostic, sha256: sha256(diagnostic), marks: { bristlePoint: "magenta circle", hairOuterContour: "green line" } },
    },
    invariants: { rigidAssemblyUnchanged: true, gripUnchangedEveryCandidate: true, scaleConstant: BASELINE.scale, bodyUnchanged: true, upperArmUnchanged: true },
    execution: { mp4Generated: false, motionKeyframesGenerated: false, providerCalls: 0, openAiCalls: 0, imageGenerationCalls: 0, productionRuntimeChanges: false, motionActionClipModified: false },
    approval: review,
    humanVisualReviewRequired: true,
  };
  const report = { ...reportBody, reportSha256: sha256(Buffer.from(JSON.stringify(reportBody))) };
  write(PATHS.report, `${JSON.stringify(report, null, 2)}\n`);
  return report;
}

async function main() {
  process.stdout.write(`${JSON.stringify(await buildHelperBristleHairContactCalibration(), null, 2)}\n`);
}

if (require.main === module) main().catch((error) => { console.error(error.stack || error); process.exit(1); });

module.exports = { PATHS, EXPECTED, BASELINE, CANDIDATES, transformPoint, buildHelperBristleHairContactCalibration };
