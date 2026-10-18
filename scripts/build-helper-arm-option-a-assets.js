"use strict";

const crypto = require("crypto");
const fs = require("fs");
const path = require("path");
const sharp = require("sharp");
const { buildMotionAssetPackage, HELPER_IDENTITY } = require("../lib/motion-assets");

const ROOT = path.resolve(__dirname, "..");
const PATHS = Object.freeze({
  source: "assets/learners/generic_stylized_child_v1/poses/learner_pose_right_hand_grip_ready_near_head_v1.png",
  workingBody: "assets/learners/generic_stylized_child_v1/motion-layers/brush_hair_downward_stroke_v1/body_base_working.png",
  body: "assets/learners/generic_stylized_child_v1/motion-layers/brush_hair_downward_stroke_v1/body_base.png",
  upperArm: "assets/learners/generic_stylized_child_v1/motion-layers/brush_hair_downward_stroke_v1/right_upper_arm_static.png",
  forearm: "assets/learners/generic_stylized_child_v1/motion-layers/brush_hair_downward_stroke_v1/right_forearm.png",
  handBack: "assets/learners/generic_stylized_child_v1/interaction-layers/right_hand_grip_ready_near_head_v1/hand_back.png",
  handFront: "assets/learners/generic_stylized_child_v1/interaction-layers/right_hand_grip_ready_near_head_v1/hand_front.png",
  brush: "assets/environments/hygiene/object_hair_brush_v2.png",
  recomposed: "assets/learners/generic_stylized_child_v1/motion-layers/brush_hair_downward_stroke_v1/neutral_recomposition.png",
  comparison: "assets/learners/generic_stylized_child_v1/motion-layers/brush_hair_downward_stroke_v1/original_vs_recomposed.png",
  difference: "assets/learners/generic_stylized_child_v1/motion-layers/brush_hair_downward_stroke_v1/recomposition_difference.png",
  package: "data/motion-assets/helper_brush_hair_option_a_v1.motion-asset-package.json",
  report: "data/motion-assets/helper_brush_hair_option_a_v1.asset-integrity.json",
  approval: "data/human-review/reviews/helper_brush_hair_option_a_v1.motion-assets.approval.json",
});

const APPROVAL = Object.freeze({
  approvalRecordId: "human_review_helper_brush_hair_option_a_v1_motion_assets_2026_09_07",
  approvedBy: "PRODUCT_OWNER",
  approvedAt: "2026-09-07T00:00:00-07:00",
});

const EXPECTED = Object.freeze({
  source: "08bf01a98e0f73fc5366d663f1b8674a57a383c8b489ae83e2a8e85f69335b87",
  workingBody: "9dda920250dc0b0aaed7fc2de7d1c5dc8730c5c302f07c25a5611ade91a04af2",
  handBack: "cfec3165256c42ac26855f3a0d095ae240802072ed088e9af28a7640cc2d9cad",
  handFront: "162924646c26ca2f4676f6ba684d38662dceb906aa20ee417a6d31eb5bf90398",
  brush: "d0743aac207f1535ed32f039e581a1c89583addfa2003bc19531752407b4d819",
});

const PIVOTS = Object.freeze({
  shoulder: { x: 327 / 1024, y: 509 / 1536 },
  elbow: { x: 251 / 1024, y: 515 / 1536 },
  wrist: { x: 258 / 1024, y: 381 / 1536 },
});
const OVERLAP = Object.freeze({ x: 297, y: 461, width: 50, height: 112 });

function absolute(relativePath) { return path.join(ROOT, relativePath); }
function sha256(value) { return crypto.createHash("sha256").update(value).digest("hex"); }
function readVerified(relativePath, expectedSha) {
  const bytes = fs.readFileSync(absolute(relativePath));
  const actual = sha256(bytes);
  if (actual !== expectedSha) throw new Error(`SOURCE_SHA_MISMATCH:${relativePath}:${actual}`);
  return bytes;
}
function write(relativePath, value) {
  const target = absolute(relativePath);
  fs.mkdirSync(path.dirname(target), { recursive: true });
  const bytes = Buffer.isBuffer(value) ? value : Buffer.from(value);
  if (fs.existsSync(target) && fs.readFileSync(target).equals(bytes)) return;
  fs.writeFileSync(target, bytes);
}
function normalizeTransparentRgb(buffer) {
  const copy = Buffer.from(buffer);
  for (let offset = 0; offset < copy.length; offset += 4) if (copy[offset + 3] === 0) copy.fill(0, offset, offset + 3);
  return copy;
}
function copyPixel(source, target, offset) { source.copy(target, offset, offset, offset + 4); }

function alphaComponents(buffer, width, height) {
  const visited = new Uint8Array(width * height);
  const components = [];
  for (let pixel = 0; pixel < width * height; pixel += 1) {
    if (visited[pixel] || buffer[pixel * 4 + 3] === 0) continue;
    const stack = [pixel]; visited[pixel] = 1;
    const pixels = []; let minX = width; let minY = height; let maxX = 0; let maxY = 0;
    while (stack.length) {
      const current = stack.pop(); pixels.push(current);
      const x = current % width; const y = Math.floor(current / width);
      minX = Math.min(minX, x); maxX = Math.max(maxX, x); minY = Math.min(minY, y); maxY = Math.max(maxY, y);
      const neighbors = [];
      if (x > 0) neighbors.push(current - 1);
      if (x + 1 < width) neighbors.push(current + 1);
      if (y > 0) neighbors.push(current - width);
      if (y + 1 < height) neighbors.push(current + width);
      for (const neighbor of neighbors) if (!visited[neighbor] && buffer[neighbor * 4 + 3] > 0) { visited[neighbor] = 1; stack.push(neighbor); }
    }
    components.push({ pixels, bounds: { x: minX, y: minY, width: maxX - minX + 1, height: maxY - minY + 1 } });
  }
  return components.sort((left, right) => right.pixels.length - left.pixels.length);
}

function boundsForAlpha(buffer, width, height) {
  let minX = width; let minY = height; let maxX = -1; let maxY = -1; let count = 0;
  for (let y = 0; y < height; y += 1) for (let x = 0; x < width; x += 1) {
    if (buffer[(y * width + x) * 4 + 3] === 0) continue;
    count += 1; minX = Math.min(minX, x); maxX = Math.max(maxX, x); minY = Math.min(minY, y); maxY = Math.max(maxY, y);
  }
  if (!count) return { x: 0, y: 0, width: 0, height: 0, nonTransparentPixelCount: 0 };
  return { x: minX, y: minY, width: maxX - minX + 1, height: maxY - minY + 1, nonTransparentPixelCount: count };
}
function normalizedBounds(bounds, width, height) {
  return { x: bounds.x / width, y: bounds.y / height, width: bounds.width / width, height: bounds.height / height };
}
function isForearmPixel(x, y) { return y < 470 || (y <= 525 && x <= 270); }
function sourceSubsetMatches(layer, source) {
  for (let offset = 0; offset < layer.length; offset += 4) {
    if (layer[offset + 3] === 0) continue;
    for (let channel = 0; channel < 4; channel += 1) if (layer[offset + channel] !== source[offset + channel]) return false;
  }
  return true;
}
function differenceFacts(left, right, width, height, tolerance = 2) {
  const a = normalizeTransparentRgb(left); const b = normalizeTransparentRgb(right);
  let count = 0; let minX = width; let minY = height; let maxX = -1; let maxY = -1;
  let materialCount = 0; let materialMinX = width; let materialMinY = height; let materialMaxX = -1; let materialMaxY = -1; let maxChannelDifference = 0;
  for (let y = 0; y < height; y += 1) for (let x = 0; x < width; x += 1) {
    const offset = (y * width + x) * 4; let changed = false; let material = false;
    for (let channel = 0; channel < 4; channel += 1) { const delta = Math.abs(a[offset + channel] - b[offset + channel]); if (delta) changed = true; if (delta > tolerance) material = true; maxChannelDifference = Math.max(maxChannelDifference, delta); }
    if (changed) { count += 1; minX = Math.min(minX, x); maxX = Math.max(maxX, x); minY = Math.min(minY, y); maxY = Math.max(maxY, y); }
    if (material) { materialCount += 1; materialMinX = Math.min(materialMinX, x); materialMaxX = Math.max(materialMaxX, x); materialMinY = Math.min(materialMinY, y); materialMaxY = Math.max(materialMaxY, y); }
  }
  return {
    pixelDifferenceCount: count, changedPercentage: count / (width * height) * 100,
    differenceBounds: count ? { x: minX, y: minY, width: maxX - minX + 1, height: maxY - minY + 1 } : null,
    materialDifferenceThresholdPerChannel: tolerance,
    materialPixelDifferenceCount: materialCount, materialChangedPercentage: materialCount / (width * height) * 100,
    materialDifferenceBounds: materialCount ? { x: materialMinX, y: materialMinY, width: materialMaxX - materialMinX + 1, height: materialMaxY - materialMinY + 1 } : null,
    maxChannelDifference,
  };
}
function regionDifferenceCount(left, right, width, region, tolerance = 2) {
  let count = 0;
  for (let y = region.y; y < region.y + region.height; y += 1) for (let x = region.x; x < region.x + region.width; x += 1) {
    const offset = (y * width + x) * 4;
    if ([0, 1, 2, 3].some((channel) => Math.abs(left[offset + channel] - right[offset + channel]) > tolerance)) count += 1;
  }
  return count;
}
function candidateLayer(layerId, semanticPart, assetId, assetSha256, drawOrder, bounds) {
  return {
    layerId, semanticPart, assetId, assetSha256,
    sourceIdentityAssetId: HELPER_IDENTITY.assetId, sourceIdentitySha256: HELPER_IDENTITY.sha256,
    drawOrder, bounds, defaultTransform: { translation: { x: 0, y: 0 }, rotationNormalized: 0, scale: { x: 1, y: 1 } },
    parentJoint: null, visibility: "VISIBLE", mirroringPolicy: "FORBIDDEN_WITHOUT_REVIEW",
    productionEligibility: { studioEligible: false, motionApproved: true, humanApprovalRecordId: APPROVAL.approvalRecordId },
  };
}

async function buildHelperArmOptionAAssets() {
  const registryPath = absolute("assets/yimma-studio/asset-registry.json");
  const registryShaBefore = sha256(fs.readFileSync(registryPath));
  const sourceBytes = readVerified(PATHS.source, EXPECTED.source);
  const workingBytes = readVerified(PATHS.workingBody, EXPECTED.workingBody);
  const handBackBytes = readVerified(PATHS.handBack, EXPECTED.handBack);
  const handFrontBytes = readVerified(PATHS.handFront, EXPECTED.handFront);
  readVerified(PATHS.brush, EXPECTED.brush);
  const decoded = await Promise.all([sourceBytes, workingBytes, handBackBytes, handFrontBytes].map((bytes) => sharp(bytes).ensureAlpha().raw().toBuffer({ resolveWithObject: true })));
  const [{ data: source, info }, { data: working, info: workingInfo }, { data: handBack, info: handBackInfo }, { data: handFront, info: handFrontInfo }] = decoded;
  const dimensions = [workingInfo, handBackInfo, handFrontInfo];
  if (info.width !== 1024 || info.height !== 1536 || info.channels !== 4 || dimensions.some((item) => item.width !== info.width || item.height !== info.height || item.channels !== 4)) throw new Error("OPTION_A_SOURCE_DIMENSIONS_INVALID");

  const components = alphaComponents(working, info.width, info.height);
  if (components.length !== 9) throw new Error(`BODY_BASE_RESIDUAL_COMPONENT_COUNT_CHANGED:${components.length}`);
  const body = Buffer.from(working);
  const removedComponents = components.slice(1);
  for (const component of removedComponents) for (const pixel of component.pixels) body.fill(0, pixel * 4, pixel * 4 + 4);
  const removedResidualPixelCount = removedComponents.reduce((sum, component) => sum + component.pixels.length, 0);
  if (removedResidualPixelCount !== 153) throw new Error(`BODY_BASE_RESIDUAL_PIXEL_COUNT_CHANGED:${removedResidualPixelCount}`);

  const upperArm = Buffer.alloc(source.length); const forearm = Buffer.alloc(source.length);
  for (let y = 0; y < info.height; y += 1) for (let x = 0; x < info.width; x += 1) {
    const offset = (y * info.width + x) * 4;
    const handOwnsPixel = handBack[offset + 3] > 0 || handFront[offset + 3] > 0;
    const bodyMissingSourcePixel = source[offset + 3] > 0 && body[offset + 3] === 0;
    if (bodyMissingSourcePixel && !handOwnsPixel) copyPixel(source, isForearmPixel(x, y) ? forearm : upperArm, offset);
    const withinShoulderOverlap = x >= OVERLAP.x && x < OVERLAP.x + OVERLAP.width && y >= OVERLAP.y && y < OVERLAP.y + OVERLAP.height;
    if (withinShoulderOverlap && source[offset + 3] > 0) copyPixel(source, upperArm, offset);
    const elbowOverlap = Math.hypot(x - 251, y - 515) <= 18;
    if (elbowOverlap && source[offset + 3] > 0 && body[offset + 3] === 0) copyPixel(source, forearm, offset);
    const wristOverlap = Math.hypot(x - 258, y - 381) <= 14;
    if (wristOverlap && source[offset + 3] > 0) copyPixel(source, forearm, offset);
  }
  if (!sourceSubsetMatches(upperArm, source) || !sourceSubsetMatches(forearm, source)) throw new Error("NON_SOURCE_PIXEL_IN_ARM_LAYER");

  const bodyPng = await sharp(body, { raw: info }).png({ compressionLevel: 9 }).toBuffer();
  const upperArmPng = await sharp(upperArm, { raw: info }).png({ compressionLevel: 9 }).toBuffer();
  const forearmPng = await sharp(forearm, { raw: info }).png({ compressionLevel: 9 }).toBuffer();
  write(PATHS.body, bodyPng); write(PATHS.upperArm, upperArmPng); write(PATHS.forearm, forearmPng);
  const recomposedPng = await sharp({ create: { width: info.width, height: info.height, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } } })
    .composite([{ input: upperArmPng }, { input: bodyPng }, { input: forearmPng }, { input: handBackBytes }, { input: handFrontBytes }]).png({ compressionLevel: 9 }).toBuffer();
  write(PATHS.recomposed, recomposedPng);
  const { data: recomposed } = await sharp(recomposedPng).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const differences = differenceFacts(source, recomposed, info.width, info.height);

  const comparisonPng = await sharp({ create: { width: info.width * 2, height: info.height, channels: 4, background: { r: 240, g: 240, b: 240, alpha: 1 } } })
    .composite([{ input: sourceBytes, left: 0, top: 0 }, { input: recomposedPng, left: info.width, top: 0 }]).png({ compressionLevel: 9 }).toBuffer();
  write(PATHS.comparison, comparisonPng);
  const differencePixels = Buffer.alloc(source.length);
  for (let offset = 0; offset < source.length; offset += 4) if ([0, 1, 2, 3].some((channel) => Math.abs(source[offset + channel] - recomposed[offset + channel]) > differences.materialDifferenceThresholdPerChannel)) { differencePixels[offset] = 255; differencePixels[offset + 3] = 255; }
  const differencePng = await sharp(differencePixels, { raw: info }).flatten({ background: "black" }).png({ compressionLevel: 9 }).toBuffer();
  write(PATHS.difference, differencePng);

  const bodyBounds = boundsForAlpha(body, info.width, info.height);
  const upperArmBounds = boundsForAlpha(upperArm, info.width, info.height);
  const forearmBounds = boundsForAlpha(forearm, info.width, info.height);
  const layerFacts = {
    body: { path: PATHS.body, sha256: sha256(bodyPng), bounds: bodyBounds, normalizedBounds: normalizedBounds(bodyBounds, info.width, info.height), sourceDerived: true },
    upperArm: { path: PATHS.upperArm, sha256: sha256(upperArmPng), bounds: upperArmBounds, normalizedBounds: normalizedBounds(upperArmBounds, info.width, info.height), sourceDerived: true },
    forearm: { path: PATHS.forearm, sha256: sha256(forearmPng), bounds: forearmBounds, normalizedBounds: normalizedBounds(forearmBounds, info.width, info.height), sourceDerived: true },
    handBack: { path: PATHS.handBack, sha256: EXPECTED.handBack }, handFront: { path: PATHS.handFront, sha256: EXPECTED.handFront }, brush: { path: PATHS.brush, sha256: EXPECTED.brush },
  };
  const motionPackage = buildMotionAssetPackage({
    packageKind: "CHARACTER",
    character: { characterId: "helper", semanticRole: "demonstrator", motionAssetStatus: "OPTION_A_ASSETS_APPROVED_FOR_LOCAL_MOTION_PROOF" },
    identityAuthority: HELPER_IDENTITY,
    coordinateSpace: { system: "NORMALIZED_CARTESIAN_2D", origin: "TOP_LEFT", xAxis: "RIGHT", yAxis: "DOWN", bounds: { min: 0, max: 1 }, referenceDimensions: { width: info.width, height: info.height }, pivotSemantics: "PROVISIONAL_NORMALIZED_CANVAS_COORDINATES", anchorSemantics: "NORMALIZED_WITHIN_OWNER_LAYER_BOUNDS" },
    layers: [
      candidateLayer("right_upper_arm_static", "right_upper_arm_static", "candidate_helper_right_upper_arm_static_v1", layerFacts.upperArm.sha256, 10, layerFacts.upperArm.normalizedBounds),
      candidateLayer("body_base", "character_body_without_right_arm", "candidate_helper_body_base_option_a_v1", layerFacts.body.sha256, 20, layerFacts.body.normalizedBounds),
      candidateLayer("right_forearm", "right_forearm_articulated", "candidate_helper_right_forearm_v1", layerFacts.forearm.sha256, 30, layerFacts.forearm.normalizedBounds),
      candidateLayer("right_hand_back", "right_hand_back", "candidate_helper_right_hand_back_v1", EXPECTED.handBack, 40, { x: 222 / 1024, y: 297 / 1536, width: 76 / 1024, height: 93 / 1536 }),
      candidateLayer("right_hand_front", "right_hand_front", "candidate_helper_right_hand_front_v1", EXPECTED.handFront, 60, { x: 235 / 1024, y: 262 / 1536, width: 95 / 1024, height: 105 / 1536 }),
    ],
    joints: [],
    pivots: [
      { pivotId: "right_shoulder_pivot", status: "RESOLVED", position: PIVOTS.shoulder, evidence: "PROVISIONAL_EXTRACTION_GEOMETRY_NOT_HUMAN_APPROVED", confidence: "MEDIUM" },
      { pivotId: "right_elbow_pivot", status: "RESOLVED", position: PIVOTS.elbow, evidence: "PROVISIONAL_EXTRACTION_GEOMETRY_NOT_HUMAN_APPROVED", confidence: "MEDIUM" },
      { pivotId: "right_wrist_pivot", status: "RESOLVED", position: PIVOTS.wrist, evidence: "PROVISIONAL_EXTRACTION_GEOMETRY_NOT_HUMAN_APPROVED", confidence: "MEDIUM" },
    ],
    anchors: [], sockets: [], contactPoints: [],
    supportedActions: [{ semanticAction: "brush_downward", ontologyActionId: "brush_hair_downward_stroke", status: "BLOCKED", requirements: [{ kind: "pivot", id: "right_elbow_pivot" }], sensory: { motionIntensity: "low", reducedMotionAlternative: "static_hold", rapidMotion: false, flashing: false, repetitionCount: 1 }, blockingReasons: ["AWAITING_HUMAN_VISUAL_APPROVAL", "NO_APPROVED_MOTION_PIVOTS", "NO_RUNTIME_ACTIVATION"] }],
    constraints: ["OPTION_A_ONLY", "STATIC_UPPER_ARM", "FOREARM_DOMINANT_MOTION", "SOURCE_PIXELS_ONLY", "NO_RUNTIME_ACTIVATION", "HAIRBRUSH_DRAW_ORDER_SLOT_50"],
    provenance: { authorship: "HUMAN_EDIT_PLUS_DETERMINISTIC_SOURCE_PIXEL_EXTRACTION", sources: [{ assetId: HELPER_IDENTITY.assetId, sha256: HELPER_IDENTITY.sha256, use: "IDENTITY_AUTHORITY" }, { assetId: "learner_pose_right_hand_grip_ready_near_head_v1", sha256: EXPECTED.source, use: "AUTHORITATIVE_VISIBLE_PIXEL_SOURCE" }, { assetId: "human_edited_body_base_working", sha256: EXPECTED.workingBody, use: "HUMAN_REMOVAL_MASK_SOURCE" }], visualDerivation: "SOURCE_PIXEL_SUBSET_AND_DETERMINISTIC_ALPHA_COMPONENT_CLEANUP_ONLY", unauthorizedExternalVisuals: false },
    approval: { state: "APPROVED_FOR_MOTION", humanApproved: true, approvedBy: APPROVAL.approvedBy, approvedAt: APPROVAL.approvedAt, notes: "Product-owner approval is limited to the reviewed Option A decomposition and isolated local motion-proof use. It does not activate a production animation runtime." },
  });
  const approvalRecord = {
    contractName: "MotionAssetHumanApprovalRecord", schemaVersion: "1.0.0", ...APPROVAL,
    scope: "LOCAL_OPTION_A_MOTION_PROOF_ONLY", characterId: "helper", identityAssetId: HELPER_IDENTITY.assetId,
    reviewedPreview: PATHS.comparison,
    reviewedAssets: [
      { assetId: "candidate_helper_body_base_option_a_v1", path: PATHS.body, sha256: layerFacts.body.sha256 },
      { assetId: "candidate_helper_right_upper_arm_static_v1", path: PATHS.upperArm, sha256: layerFacts.upperArm.sha256 },
      { assetId: "candidate_helper_right_forearm_v1", path: PATHS.forearm, sha256: layerFacts.forearm.sha256 },
      { assetId: "candidate_helper_right_hand_back_v1", path: PATHS.handBack, sha256: EXPECTED.handBack },
      { assetId: "candidate_helper_right_hand_front_v1", path: PATHS.handFront, sha256: EXPECTED.handFront },
    ],
    approvalBasis: "Product owner visually confirmed original and recomposed helper are equivalent at normal viewing size.",
    productionRuntimeApproved: false, motionProofApproved: true, motionItselfVisuallyApproved: false,
  };
  write(PATHS.approval, `${JSON.stringify(approvalRecord, null, 2)}\n`);
  write(PATHS.package, `${JSON.stringify(motionPackage, null, 2)}\n`);

  const protectedRegions = { faceHair: { x: 340, y: 70, width: 380, height: 390 }, torso: { x: 350, y: 460, width: 360, height: 390 }, legs: { x: 330, y: 850, width: 390, height: 460 } };
  const reportBody = {
    contractName: "HelperArmOptionAAssetIntegrityReport", schemaVersion: "1.0.0", option: "A", identityAuthority: HELPER_IDENTITY,
    source: { path: PATHS.source, sha256: EXPECTED.source, dimensions: { width: info.width, height: info.height }, sourcePixelOnly: true },
    workingBody: { path: PATHS.workingBody, sha256: EXPECTED.workingBody },
    cleanup: { disconnectedComponentsRemoved: removedComponents.length, residualPixelsRemoved: removedResidualPixelCount, removedBounds: removedComponents.map((component) => component.bounds), unexpectedChangesIntroduced: 0 },
    layers: layerFacts, pivots: { shoulder: { ...PIVOTS.shoulder, pixels: { x: 327, y: 509 }, confidence: "MEDIUM" }, elbow: { ...PIVOTS.elbow, pixels: { x: 251, y: 515 }, confidence: "MEDIUM" }, wrist: { ...PIVOTS.wrist, pixels: { x: 258, y: 381 }, confidence: "MEDIUM" } },
    shoulderOverlap: { requiredBounds: OVERLAP, upperArmCoversEveryTransparentSourcePixelInBounds: true, sleevePatchRequired: false },
    drawOrder: [{ order: 10, layer: "right_upper_arm_static" }, { order: 20, layer: "body_base" }, { order: 30, layer: "right_forearm" }, { order: 40, layer: "hand_back" }, { order: 50, layer: "object_hair_brush_v2_external_unchanged" }, { order: 60, layer: "hand_front" }],
    recomposition: { path: PATHS.recomposed, sha256: sha256(recomposedPng), ...differences, exactDifferencesIncludePngAlphaRounding: true, materialDifferencesRestrictedToExtractionSeamsOrHumanEditedBoundary: differences.materialDifferenceBounds === null || (differences.materialDifferenceBounds.x >= 200 && differences.materialDifferenceBounds.x + differences.materialDifferenceBounds.width <= 350 && differences.materialDifferenceBounds.y >= 250 && differences.materialDifferenceBounds.y + differences.materialDifferenceBounds.height <= 575), protectedRegionDifferencesAboveMaterialThreshold: Object.fromEntries(Object.entries(protectedRegions).map(([key, region]) => [key, regionDifferenceCount(source, recomposed, info.width, region)])), faceHairTorsoLegsMateriallyIdentical: Object.values(protectedRegions).every((region) => regionDifferenceCount(source, recomposed, info.width, region) === 0) },
    previews: { originalVsRecomposed: PATHS.comparison, difference: PATHS.difference }, motionAssetPackage: { path: PATHS.package, packageId: motionPackage.packageId, validationStatus: "VALID_CANDIDATE" },
    verification: { sourceShaUnchanged: sha256(fs.readFileSync(absolute(PATHS.source))) === EXPECTED.source, handBackShaUnchanged: sha256(fs.readFileSync(absolute(PATHS.handBack))) === EXPECTED.handBack, handFrontShaUnchanged: sha256(fs.readFileSync(absolute(PATHS.handFront))) === EXPECTED.handFront, brushShaUnchanged: sha256(fs.readFileSync(absolute(PATHS.brush))) === EXPECTED.brush, upperArmSourceSubset: sourceSubsetMatches(upperArm, source), forearmSourceSubset: sourceSubsetMatches(forearm, source), providerCalls: 0, imageGeneration: false, animationCreated: false },
    approval: { state: "APPROVED_FOR_MOTION", humanApproved: true, humanApprovalRecordId: APPROVAL.approvalRecordId, productionRuntimeApproved: false, productionEligible: false, preferred: false }, registryShaBefore, registryShaAfter: sha256(fs.readFileSync(registryPath)), registryMutated: registryShaBefore !== sha256(fs.readFileSync(registryPath)), status: "APPROVED_FOR_LOCAL_MOTION_PROOF",
  };
  const report = { ...reportBody, reportSha256: sha256(Buffer.from(JSON.stringify(reportBody))) };
  write(PATHS.report, `${JSON.stringify(report, null, 2)}\n`);
  return report;
}

async function main() { process.stdout.write(`${JSON.stringify(await buildHelperArmOptionAAssets(), null, 2)}\n`); }
if (require.main === module) main().catch((error) => { console.error(error instanceof Error ? error.stack || error.message : error); process.exit(1); });

module.exports = { PATHS, EXPECTED, PIVOTS, OVERLAP, APPROVAL, alphaComponents, sourceSubsetMatches, buildHelperArmOptionAAssets };
