"use strict";

const crypto = require("crypto");
const fs = require("fs");
const path = require("path");
const sharp = require("sharp");

const ROOT = path.resolve(__dirname, "..");
const DEFINITION_PATH = "data/character-interaction-primitives/learner_right_hand_grip_ready_near_head_v1.layers.json";
const REPORT_PATH = "data/character-interaction-primitives/learner_right_hand_grip_ready_near_head_v1.layer-integrity.json";

function readJson(relativePath) { return JSON.parse(fs.readFileSync(path.join(ROOT, relativePath), "utf8")); }
function sha256(value) { return crypto.createHash("sha256").update(value).digest("hex"); }
function pointInPolygon(point, polygon) {
  let inside = false;
  for (let index = 0, previous = polygon.length - 1; index < polygon.length; previous = index++) {
    const currentPoint = polygon[index];
    const previousPoint = polygon[previous];
    if (((currentPoint.y > point.y) !== (previousPoint.y > point.y))
      && point.x < ((previousPoint.x - currentPoint.x) * (point.y - currentPoint.y)) / (previousPoint.y - currentPoint.y) + currentPoint.x) inside = !inside;
  }
  return inside;
}
function inPolygons(point, polygons) { return polygons.some((polygon) => pointInPolygon(point, polygon)); }
function normalizeTransparentRgb(buffer) {
  const copy = Buffer.from(buffer);
  for (let index = 0; index < copy.length; index += 4) if (copy[index + 3] === 0) { copy[index] = 0; copy[index + 1] = 0; copy[index + 2] = 0; }
  return copy;
}

async function buildGripReadyLearnerLayers() {
  const definition = readJson(DEFINITION_PATH);
  const sourceAbsolute = path.join(ROOT, definition.sourcePath);
  const sourceBytes = fs.readFileSync(sourceAbsolute);
  if (sha256(sourceBytes) !== definition.sourceSha256) throw new Error("GRIP_LAYER_SOURCE_HASH_MISMATCH");
  const { data: source, info } = await sharp(sourceBytes).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  if (info.width !== definition.sourceDimensions.width || info.height !== definition.sourceDimensions.height || info.channels !== 4) throw new Error("GRIP_LAYER_SOURCE_DIMENSIONS_INVALID");
  const outputs = { base: Buffer.alloc(source.length), handBack: Buffer.alloc(source.length), handFront: Buffer.alloc(source.length) };
  let basePixelCount = 0; let handBackPixelCount = 0; let handFrontPixelCount = 0;
  for (let y = 0; y < info.height; y += 1) for (let x = 0; x < info.width; x += 1) {
    const offset = (y * info.width + x) * 4;
    const point = { x: (x + 0.5) / info.width, y: (y + 0.5) / info.height };
    const target = inPolygons(point, definition.layers.handFront.normalizedPolygons) ? "handFront"
      : inPolygons(point, definition.layers.handBack.normalizedPolygons) ? "handBack" : "base";
    source.copy(outputs[target], offset, offset, offset + 4);
    if (source[offset + 3] > 0) {
      if (target === "base") basePixelCount += 1;
      if (target === "handBack") handBackPixelCount += 1;
      if (target === "handFront") handFrontPixelCount += 1;
    }
  }
  if (!handBackPixelCount) throw new Error("HAND_BACK_LAYER_EMPTY");
  if (!handFrontPixelCount) throw new Error("HAND_FRONT_LAYER_EMPTY");
  const layerFacts = {};
  for (const [key, buffer] of Object.entries(outputs)) {
    const outputPath = definition.layers[key].path;
    const absolutePath = path.join(ROOT, outputPath);
    fs.mkdirSync(path.dirname(absolutePath), { recursive: true });
    const png = await sharp(buffer, { raw: info }).png({ compressionLevel: 9 }).toBuffer();
    fs.writeFileSync(absolutePath, png);
    layerFacts[key] = { path: outputPath, sha256: sha256(png), pixelSha256: sha256(normalizeTransparentRgb(buffer)), nonTransparentPixelCount: key === "base" ? basePixelCount : key === "handBack" ? handBackPixelCount : handFrontPixelCount };
  }
  const recomposed = Buffer.alloc(source.length);
  for (let index = 0; index < source.length; index += 4) {
    const selected = outputs.handFront[index + 3] > 0 ? outputs.handFront : outputs.handBack[index + 3] > 0 ? outputs.handBack : outputs.base;
    selected.copy(recomposed, index, index, index + 4);
  }
  const normalizedSource = normalizeTransparentRgb(source);
  const normalizedRecomposed = normalizeTransparentRgb(recomposed);
  let pixelDifferenceCount = 0; let maxChannelDifference = 0;
  for (let index = 0; index < normalizedSource.length; index += 4) {
    let differs = false;
    for (let channel = 0; channel < 4; channel += 1) {
      const difference = Math.abs(normalizedSource[index + channel] - normalizedRecomposed[index + channel]);
      if (difference) differs = true;
      maxChannelDifference = Math.max(maxChannelDifference, difference);
    }
    if (differs) pixelDifferenceCount += 1;
  }
  const channel = definition.emptyHandleChannel.normalizedBounds;
  let channelPixelCount = 0; let channelTransparentPixelCount = 0;
  for (let y = Math.floor(channel.y * info.height); y < Math.ceil((channel.y + channel.height) * info.height); y += 1) for (let x = Math.floor(channel.x * info.width); x < Math.ceil((channel.x + channel.width) * info.width); x += 1) {
    channelPixelCount += 1;
    if (source[(y * info.width + x) * 4 + 3] === 0) channelTransparentPixelCount += 1;
  }
  const channelTransparentFraction = channelTransparentPixelCount / channelPixelCount;
  if (channelTransparentFraction < definition.emptyHandleChannel.requiredTransparentFraction) throw new Error(`EMPTY_HANDLE_CHANNEL_NOT_CLEAR:${channelTransparentFraction}`);
  const reportBase = {
    contractName: "GripReadyPrimitiveLayerIntegrityReport",
    schemaVersion: "1.0.0",
    primitiveId: definition.primitiveId,
    assetId: definition.assetId,
    sourcePath: definition.sourcePath,
    sourceSha256: definition.sourceSha256,
    sourcePixelSha256: sha256(normalizedSource),
    layers: layerFacts,
    recomposedPixelSha256: sha256(normalizedRecomposed),
    pixelDifferenceCount,
    maxChannelDifference,
    exactVisiblePixelRecomposition: pixelDifferenceCount === 0,
    emptyHandleChannel: { ...definition.emptyHandleChannel, transparentPixelCount: channelTransparentPixelCount, totalPixelCount: channelPixelCount, transparentFraction: channelTransparentFraction, valid: channelTransparentFraction >= definition.emptyHandleChannel.requiredTransparentFraction },
    sourcePixelReuseOnly: true,
    syntheticPixelsCreated: false,
    anatomyModified: false,
    status: pixelDifferenceCount === 0 ? "PASS" : "FAIL",
  };
  const report = { ...reportBase, reportSha256: sha256(Buffer.from(JSON.stringify(reportBase))) };
  fs.writeFileSync(path.join(ROOT, REPORT_PATH), `${JSON.stringify(report, null, 2)}\n`);
  return report;
}

async function main() { process.stdout.write(`${JSON.stringify(await buildGripReadyLearnerLayers(), null, 2)}\n`); }
if (require.main === module) main().catch((error) => { console.error(error instanceof Error ? error.stack || error.message : error); process.exit(1); });
module.exports = { DEFINITION_PATH, REPORT_PATH, pointInPolygon, buildGripReadyLearnerLayers };
