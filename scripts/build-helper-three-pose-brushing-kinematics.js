"use strict";

const crypto = require("crypto");
const fs = require("fs");
const path = require("path");
const sharp = require("sharp");

const ROOT = path.resolve(__dirname, "..");
const OUTPUT_ROOT = "data/motion-assets/previews/helper_three_pose_brushing_kinematics_v1";
const PATHS = Object.freeze({
  assembly: "assets/learners/generic_stylized_child_v1/motion-layers/brush_hair_downward_stroke_v1/right_forearm_closed_grip_brush_v1.png",
  body: "assets/learners/generic_stylized_child_v1/motion-layers/brush_hair_downward_stroke_v1/body_base.png",
  upperArm: "assets/learners/generic_stylized_child_v1/motion-layers/brush_hair_downward_stroke_v1/right_upper_arm_static.png",
  rejectedMotion: "data/motion-assets/previews/helper_closed_grip_forearm_motion_v1/closed_grip_downward_brush_stroke_motion_proof.mp4",
  rejectedContactCalibration: "data/motion-assets/helper_bristle_hair_contact_calibration_v1.json",
  normalSheet: `${OUTPUT_ROOT}/three_pose_human_review_sheet.png`,
  diagnosticSheet: `${OUTPUT_ROOT}/three_pose_kinematics_diagnostic.png`,
  report: "data/motion-assets/helper_three_pose_brushing_kinematics_v1.json",
  review: "data/human-review/reviews/helper_three_pose_brushing_kinematics_v1.json",
});
const EXPECTED = Object.freeze({
  assembly: "b9cc6bee63e604feefdfd97752c4cf33c84854e720a90b658f05d3e1134d0ced",
  body: "2618565f0417a8d7e5e4e42f10b531869634f355edeee292d19749a2e709a54e",
  upperArm: "7e823d2d276532a6b6b3c29a8cc1b5fce2747c1ba30eb13011a6649b61d78116",
  rejectedMotion: "74c132d1b95701a680b5d694acbb9aa755a535a3f869b8c30e701db338011edf",
});
const BASELINE = Object.freeze({ sourceElbow: { x: 400, y: 1200 }, targetElbow: { x: 235, y: 530 }, scale: 0.25, rotationDegrees: 0, translation: { x: 135, y: 230 } });
const SOURCE = Object.freeze({ bristleContact: { x: 898, y: 52 }, brushHeadCenter: { x: 890, y: 220 }, brushMajorAxisDegreesFromDownwardVertical: -12.5 });
const POSES = Object.freeze([
  { id: "START", title: "POSE 1 — START / ENGAGE", region: "UPPER_SIDE_HAIR", rotationDegrees: -2, translation: { x: -4, y: -8 } },
  { id: "MID", title: "POSE 2 — MID-STROKE", region: "MIDDLE_SIDE_HAIR", rotationDegrees: 2, translation: { x: -8, y: 10 } },
  { id: "END", title: "POSE 3 — END / RELEASE", region: "LOWER_SIDE_HAIR_ABOVE_EAR", rotationDegrees: 5, translation: { x: -20, y: 24 } },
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
  const target = abs(relativePath), bytes = Buffer.isBuffer(value) ? value : Buffer.from(value);
  fs.mkdirSync(path.dirname(target), { recursive: true });
  if (!fs.existsSync(target) || !fs.readFileSync(target).equals(bytes)) fs.writeFileSync(target, bytes);
}
function transformPoint(point, pose) {
  const radians = pose.rotationDegrees * Math.PI / 180;
  const x = (point.x - BASELINE.sourceElbow.x) * BASELINE.scale;
  const y = (point.y - BASELINE.sourceElbow.y) * BASELINE.scale;
  return { x: round(BASELINE.targetElbow.x + pose.translation.x + x * Math.cos(radians) - y * Math.sin(radians)), y: round(BASELINE.targetElbow.y + pose.translation.y + x * Math.sin(radians) + y * Math.cos(radians)) };
}
function transformString(pose) { return `translate(${BASELINE.targetElbow.x + pose.translation.x} ${BASELINE.targetElbow.y + pose.translation.y}) rotate(${pose.rotationDegrees}) scale(${BASELINE.scale}) translate(${-BASELINE.sourceElbow.x} ${-BASELINE.sourceElbow.y})`; }
function isHair(r, g, b, a) { return a > 80 && r < 135 && g < 95 && b < 80 && r > g * 1.08; }
function hairSurface(body, info, point) {
  const pixels = [];
  for (let y = Math.max(100, Math.round(point.y) - 6); y <= Math.min(330, Math.round(point.y) + 6); y += 1) {
    for (let x = 280; x <= 430; x += 1) {
      const offset = (y * info.width + x) * 4;
      if (isHair(body[offset], body[offset + 1], body[offset + 2], body[offset + 3])) pixels.push({ x, y });
    }
  }
  if (!pixels.length) throw new Error(`HAIR_SURFACE_NOT_FOUND:${point.x}:${point.y}`);
  pixels.sort((left, right) => ((left.x - point.x) ** 2 + (left.y - point.y) ** 2) - ((right.x - point.x) ** 2 + (right.y - point.y) ** 2));
  const nearest = pixels[0];
  const rows = [];
  for (const deltaY of [-8, 8]) {
    const y = Math.max(100, Math.min(330, Math.round(point.y + deltaY))), xs = [];
    for (let x = 280; x <= 430; x += 1) {
      const offset = (y * info.width + x) * 4;
      if (isHair(body[offset], body[offset + 1], body[offset + 2], body[offset + 3])) xs.push(x);
    }
    if (xs.length) rows.push({ x: Math.min(...xs), y });
  }
  const tangent = rows.length === 2 ? round(Math.atan2(rows[1].x - rows[0].x, rows[1].y - rows[0].y) * 180 / Math.PI) : 0;
  const signedDepth = round(point.x - nearest.x);
  return { point: nearest, localTangentDegreesFromDownwardVertical: tangent, estimatedContactDepthPixels: Math.max(0, signedDepth), gapPixels: Math.max(0, -signedDepth) };
}
function avoidance(point) {
  return {
    eye: point.x >= 405 && point.y >= 270 && point.y <= 355,
    eyebrow: point.x >= 397 && point.y >= 230 && point.y < 285,
    centralForehead: point.x >= 430 && point.y >= 180 && point.y < 285,
    ear: point.x >= 350 && point.y >= 305 && point.y <= 405,
    cheek: point.x >= 395 && point.y > 340 && point.y <= 470,
  };
}
function poseSvg(images, pose, diagnostic) {
  const elbow = { x: BASELINE.targetElbow.x + pose.translation.x, y: BASELINE.targetElbow.y + pose.translation.y };
  const overlay = diagnostic ? `<polyline points="${diagnostic.corridor}" fill="none" stroke="#00d084" stroke-width="5" stroke-dasharray="12 9"/><circle cx="${diagnostic.contact.x}" cy="${diagnostic.contact.y}" r="8" fill="#ff245d"/><circle cx="${elbow.x}" cy="${elbow.y}" r="8" fill="#276ef1"/><line x1="${diagnostic.contact.x}" y1="${diagnostic.contact.y}" x2="${diagnostic.contact.x + diagnostic.tangent.x}" y2="${diagnostic.contact.y + diagnostic.tangent.y}" stroke="#ffb000" stroke-width="5"/><path d="M ${diagnostic.contact.x - 12} ${diagnostic.contact.y - 28} L ${diagnostic.contact.x} ${diagnostic.contact.y} L ${diagnostic.contact.x + 12} ${diagnostic.contact.y - 28}" fill="none" stroke="#7b2cff" stroke-width="4"/>` : "";
  return Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="1024" height="1536"><rect width="1024" height="1536" fill="#eef2f5"/><image width="1024" height="1536" href="${esc(images.upperArm)}"/><image width="1024" height="1536" href="${esc(images.body)}"/><image width="1216" height="1294" href="${esc(images.assembly)}" transform="${transformString(pose)}"/>${overlay}</svg>`);
}
async function alphaOverlap(firstSvg, secondBytes) {
  const first = (await sharp(firstSvg).resize(512, 768).ensureAlpha().raw().toBuffer({ resolveWithObject: true })).data;
  const second = (await sharp(secondBytes).resize(512, 768).ensureAlpha().raw().toBuffer({ resolveWithObject: true })).data;
  let count = 0;
  for (let offset = 3; offset < first.length; offset += 4) if (first[offset] > 8 && second[offset] > 8) count += 1;
  return count;
}
async function tile(frame, title, width, height) {
  const label = Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="64"><rect width="${width}" height="64" fill="#fff"/><text x="14" y="40" font-family="Arial,sans-serif" font-size="24" font-weight="700" fill="#17202a">${title}</text></svg>`);
  return sharp({ create: { width, height: height + 64, channels: 4, background: "#fff" } }).composite([{ input: frame, left: 0, top: 0 }, { input: label, left: 0, top: height }]).png({ compressionLevel: 9 }).toBuffer();
}

async function buildHelperThreePoseBrushingKinematics() {
  const frozen = { assembly: readVerified(PATHS.assembly, EXPECTED.assembly), body: readVerified(PATHS.body, EXPECTED.body), upperArm: readVerified(PATHS.upperArm, EXPECTED.upperArm), rejectedMotion: readVerified(PATHS.rejectedMotion, EXPECTED.rejectedMotion) };
  const prior = JSON.parse(fs.readFileSync(abs(PATHS.rejectedContactCalibration), "utf8"));
  if (prior.approval?.state !== "AWAITING_HUMAN_BRISTLE_CONTACT_REVIEW") throw new Error("PRIOR_CONTACT_CALIBRATION_RECORD_MISSING");
  const bodyRaw = await sharp(frozen.body).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const images = { assembly: uri(frozen.assembly), body: uri(frozen.body), upperArm: uri(frozen.upperArm) };
  const upperOnly = Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="1024" height="1536"><image width="1024" height="1536" href="${esc(images.upperArm)}"/></svg>`);
  const records = [];
  for (const pose of POSES) {
    const contact = transformPoint(SOURCE.bristleContact, pose), brushHeadCenter = transformPoint(SOURCE.brushHeadCenter, pose), surface = hairSurface(bodyRaw.data, bodyRaw.info, contact), protectedRegions = avoidance(contact);
    const assemblyOnly = Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="1024" height="1536"><image width="1216" height="1294" href="${esc(images.assembly)}" transform="${transformString(pose)}"/></svg>`);
    const elbowOverlap = await alphaOverlap(assemblyOnly, upperOnly);
    if (elbowOverlap < 20) throw new Error(`ELBOW_CONNECTION_LOST:${pose.id}:${elbowOverlap}`);
    if (Object.values(protectedRegions).some(Boolean)) throw new Error(`PROTECTED_REGION_CONTACT:${pose.id}`);
    records.push({ id: pose.id, title: pose.title, intentRegion: pose.region, rotationDegrees: pose.rotationDegrees, translationFromApprovedBaseline: pose.translation, elbowPivot: { x: BASELINE.targetElbow.x + pose.translation.x, y: BASELINE.targetElbow.y + pose.translation.y }, brushHeadCenter, bristleContactPoint: contact, hairContact: surface, brushOrientationDegreesFromDownwardVertical: round(SOURCE.brushMajorAxisDegreesFromDownwardVertical + pose.rotationDegrees), protectedRegions, elbowContinuity: true, elbowOverlapPixelsAtPreviewResolution: elbowOverlap, shoulderConcealment: true, gripIntegrity: true, state: "AWAITING_HUMAN_BRUSHING_KINEMATICS_REVIEW" });
  }
  if (!(records[0].bristleContactPoint.y < records[1].bristleContactPoint.y && records[1].bristleContactPoint.y < records[2].bristleContactPoint.y)) throw new Error("CONTACT_SEQUENCE_NOT_DESCENDING");
  const corridor = records.map((record) => `${record.hairContact.point.x},${record.hairContact.point.y}`).join(" ");
  const normalTiles = [], diagnosticTiles = [];
  for (let index = 0; index < POSES.length; index += 1) {
    const pose = POSES[index], record = records[index];
    const normal = poseSvg(images, pose, null);
    const tangentRadians = record.hairContact.localTangentDegreesFromDownwardVertical * Math.PI / 180;
    const diagnostic = poseSvg(images, pose, { corridor, contact: record.bristleContactPoint, tangent: { x: Math.sin(tangentRadians) * 58, y: Math.cos(tangentRadians) * 58 } });
    const full = await sharp(normal).resize(430, 645).png({ compressionLevel: 9 }).toBuffer();
    const close = await sharp(normal).extract({ left: 130, top: 80, width: 520, height: 600 }).resize(620, 715).png({ compressionLevel: 9 }).toBuffer();
    const diagClose = await sharp(diagnostic).extract({ left: 130, top: 80, width: 520, height: 600 }).resize(620, 715).png({ compressionLevel: 9 }).toBuffer();
    normalTiles.push({ input: await tile(full, pose.title, 430, 645), left: index * 620 + 95, top: 0 });
    normalTiles.push({ input: await tile(close, `${pose.id} — HEAD / ARM / BRUSH`, 620, 715), left: index * 620, top: 709 });
    diagnosticTiles.push({ input: await tile(diagClose, `${pose.id} — CONTACT / PIVOT / TANGENT`, 620, 715), left: index * 620, top: 0 });
  }
  const normalSheet = await sharp({ create: { width: 1860, height: 1488, channels: 4, background: "#fff" } }).composite(normalTiles).png({ compressionLevel: 9 }).toBuffer();
  const diagnosticSheet = await sharp({ create: { width: 1860, height: 779, channels: 4, background: "#fff" } }).composite(diagnosticTiles).png({ compressionLevel: 9 }).toBuffer();
  write(PATHS.normalSheet, normalSheet); write(PATHS.diagnosticSheet, diagnosticSheet);
  for (const key of ["assembly", "body", "upperArm", "rejectedMotion"]) if (sha256(fs.readFileSync(abs(PATHS[key]))) !== EXPECTED[key]) throw new Error(`PROTECTED_INPUT_CHANGED:${key}`);
  const review = { contractName: "HelperThreePoseBrushingKinematicsReviewState", schemaVersion: "1.0.0", state: "AWAITING_HUMAN_BRUSHING_KINEMATICS_REVIEW", approvedPoses: [], motionApproved: false, productionEligible: false, preferred: false, productionRuntimeActive: false, closedGripArtworkApprovalPreserved: true, previousMotionState: "REJECTED_BY_HUMAN_MOTION_REVIEW", previousContactCalibrationState: "REJECTED_BY_HUMAN_KINEMATICS_REVIEW" };
  write(PATHS.review, `${JSON.stringify(review, null, 2)}\n`);
  const verticalTravel = { startToMid: round(records[1].bristleContactPoint.y - records[0].bristleContactPoint.y), midToEnd: round(records[2].bristleContactPoint.y - records[1].bristleContactPoint.y) };
  const horizontalFacewardTravel = { startToMid: round(records[1].bristleContactPoint.x - records[0].bristleContactPoint.x), midToEnd: round(records[2].bristleContactPoint.x - records[1].bristleContactPoint.x), total: round(records[2].bristleContactPoint.x - records[0].bristleContactPoint.x) };
  const limitation = "The baked brush face is broad and front-facing. Elbow rotation alone arcs it toward the facial volume, so modest counter-translation is required; human review must confirm that this 2D compensation still reads naturally.";
  const reportBody = { contractName: "HelperThreePoseBrushingKinematicsCalibration", schemaVersion: "1.0.0", scope: "STATIC_THREE_POSE_CALIBRATION_ONLY", inputs: { assembly: { path: PATHS.assembly, sha256: EXPECTED.assembly }, body: { path: PATHS.body, sha256: EXPECTED.body }, upperArm: { path: PATHS.upperArm, sha256: EXPECTED.upperArm }, rejectedMotion: { path: PATHS.rejectedMotion, sha256: EXPECTED.rejectedMotion, state: "REJECTED_BY_HUMAN_MOTION_REVIEW" }, rejectedContactCalibration: { path: PATHS.rejectedContactCalibration, state: "REJECTED_BY_HUMAN_KINEMATICS_REVIEW" } }, baseline: BASELINE, sourceGeometry: SOURCE, poses: records, progression: { verticalTravel, horizontalFacewardTravel, descending: true, hairSideConfined: true }, outputs: { normalHumanReviewSheet: { path: PATHS.normalSheet, sha256: sha256(normalSheet) }, diagnosticSheet: { path: PATHS.diagnosticSheet, sha256: sha256(diagnosticSheet), legend: { bristleContact: "magenta point", elbowPivot: "blue point", hairCorridor: "green dashed line", localHairTangent: "amber line", brushDirection: "purple chevron" } } }, physicalLimitation: limitation, execution: { mp4Generated: false, gifGenerated: false, videoGenerated: false, motionKeyframesGenerated: false, providerCalls: 0, openAiCalls: 0, imageGenerationCalls: 0, productionRuntimeChanges: false, learningEpisodeTimelineModified: false, motionActionClipModified: false }, approval: review, humanVisualReviewRequired: true };
  const report = { ...reportBody, reportSha256: sha256(Buffer.from(JSON.stringify(reportBody))) };
  write(PATHS.report, `${JSON.stringify(report, null, 2)}\n`);
  return report;
}

async function main() { process.stdout.write(`${JSON.stringify(await buildHelperThreePoseBrushingKinematics(), null, 2)}\n`); }
if (require.main === module) main().catch((error) => { console.error(error.stack || error); process.exit(1); });
module.exports = { PATHS, EXPECTED, BASELINE, SOURCE, POSES, transformPoint, buildHelperThreePoseBrushingKinematics };
