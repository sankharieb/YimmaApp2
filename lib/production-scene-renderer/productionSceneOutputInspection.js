"use strict";

const crypto = require("crypto");
const fs = require("fs");
const path = require("path");
const sharp = require("sharp");

function sha256(buffer) {
  return crypto.createHash("sha256").update(buffer).digest("hex");
}

async function solidColorFraction(buffer, width, height, predicate) {
  const { data, info } = await sharp(buffer)
    .removeAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });
  let matches = 0;
  const pixels = width * height;
  for (let offset = 0; offset < data.length; offset += info.channels) {
    if (predicate(data[offset], data[offset + 1], data[offset + 2])) matches += 1;
  }
  return pixels === 0 ? 0 : matches / pixels;
}

async function inspectEdge(source, edge, width, height, bandSize) {
  const region = edge === "top"
    ? { left: 0, top: 0, width, height: bandSize }
    : edge === "bottom"
      ? { left: 0, top: height - bandSize, width, height: bandSize }
      : edge === "left"
        ? { left: 0, top: 0, width: bandSize, height }
        : { left: width - bandSize, top: 0, width: bandSize, height };
  const edgeBuffer = await sharp(source).extract(region).png().toBuffer();
  return {
    edge,
    blackFraction: await solidColorFraction(edgeBuffer, region.width, region.height, (r, g, b) => r <= 5 && g <= 5 && b <= 5),
    whiteFraction: await solidColorFraction(edgeBuffer, region.width, region.height, (r, g, b) => r >= 250 && g >= 250 && b >= 250),
  };
}

async function inspectProductionSceneOutput(absolutePath, expected = {}) {
  const exists = fs.existsSync(absolutePath);
  if (!exists) {
    return {
      passed: false,
      checks: { outputExists: false, decodesSuccessfully: false, dimensionsCorrect: false, mimeCorrect: false, noBlackPadding: false, noSolidWhiteBorder: false },
      diagnostics: ["OUTPUT_NOT_FOUND"],
    };
  }
  try {
    const buffer = fs.readFileSync(absolutePath);
    const metadata = await sharp(buffer, { failOn: "error" }).metadata();
    const width = metadata.width || 0;
    const height = metadata.height || 0;
    const bandSize = Math.max(1, Math.min(4, Math.floor(Math.min(width, height) / 20)));
    const edges = await Promise.all(["top", "bottom", "left", "right"].map((edge) => inspectEdge(buffer, edge, width, height, bandSize)));
    const noBlackPadding = edges.every((edge) => edge.blackFraction < 0.98);
    const noSolidWhiteBorder = edges.every((edge) => edge.whiteFraction < 0.98);
    const checks = {
      outputExists: true,
      decodesSuccessfully: true,
      dimensionsCorrect: width === expected.width && height === expected.height,
      mimeCorrect: metadata.format === "png" && expected.mimeType === "image/png",
      noBlackPadding,
      noSolidWhiteBorder,
    };
    return {
      passed: Object.values(checks).every(Boolean),
      checks,
      diagnostics: [
        ...(!checks.dimensionsCorrect ? [`OUTPUT_DIMENSIONS_MISMATCH:${width}x${height}`] : []),
        ...(!checks.mimeCorrect ? [`OUTPUT_MIME_MISMATCH:${metadata.format || "unknown"}`] : []),
        ...(!checks.noBlackPadding ? ["OUTPUT_BLACK_PADDING_DETECTED"] : []),
        ...(!checks.noSolidWhiteBorder ? ["OUTPUT_SOLID_WHITE_BORDER_DETECTED"] : []),
      ],
      width,
      height,
      mimeType: metadata.format === "png" ? "image/png" : `image/${metadata.format || "unknown"}`,
      sha256: sha256(buffer),
      edgeAnalysis: edges,
    };
  } catch (error) {
    return {
      passed: false,
      checks: { outputExists: true, decodesSuccessfully: false, dimensionsCorrect: false, mimeCorrect: false, noBlackPadding: false, noSolidWhiteBorder: false },
      diagnostics: [`OUTPUT_DECODE_FAILED:${error.message}`],
    };
  }
}

async function normalizeAndInspectProductionSceneOutput(inputBuffer, options) {
  const absoluteOutputPath = path.resolve(options.absoluteOutputPath);
  fs.mkdirSync(path.dirname(absoluteOutputPath), { recursive: true });
  await sharp(inputBuffer, { failOn: "error" })
    .rotate()
    .resize(options.width, options.height, { fit: "cover", position: "centre" })
    .png()
    .toFile(absoluteOutputPath);
  return inspectProductionSceneOutput(absoluteOutputPath, {
    width: options.width,
    height: options.height,
    mimeType: "image/png",
  });
}

module.exports = {
  inspectProductionSceneOutput,
  normalizeAndInspectProductionSceneOutput,
};
