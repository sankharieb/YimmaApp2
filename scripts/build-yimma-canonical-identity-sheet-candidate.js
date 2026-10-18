"use strict";

/* global __dirname */

const crypto = require("crypto");
const fs = require("fs");
const path = require("path");
const sharp = require("sharp");
const { createStudioAssetRegistry } = require("../lib/yimma-studio/asset-registry");

sharp.cache(false);

const PROJECT_ROOT = path.resolve(__dirname, "..");
const IMPLEMENTATION_VERSION = "yimma_canonical_identity_sheet_v1";
const OUTPUT_RELATIVE_PATH = "assets/mascot/canonical/yimma_canonical_identity_sheet_v1.png";
const MANIFEST_RELATIVE_PATH =
  "data/yimma-studio/canonical-identity-sheets/yimma_canonical_identity_sheet_v1.manifest.json";
const EXPECTED_OUTPUT_SHA256 = "03844f1a1142ab0e3fc488728d9c03b879b4f88a705c80ea9eda6d2d335470c7";
const CANVAS = Object.freeze({ width: 1536, height: 1024, channels: 4 });

const SOURCES = Object.freeze([
  Object.freeze({
    assetId: "canonical_front_v1",
    expectedPath: "assets/mascot/canonical/front.png",
    expectedSha256: "10e77f6b0e863e61aebfc6d18443b8c169f79bd642edf3ba335c3c7f0bbeb382",
    semanticView: "front",
    identityConformance: "CANONICAL_CONFORMANT",
    crop: Object.freeze({ left: 143, top: 239, width: 750, height: 668 }),
    scale: 0.64,
    placement: Object.freeze({ x: 32, y: 298, width: 480, height: 428 }),
  }),
  Object.freeze({
    assetId: "canonical_three_quarter_left_v1",
    expectedPath: "assets/mascot/canonical/three_quarter_left.png",
    expectedSha256: "056dfdc22552e497eedc79c694d70880b9e60998be71cf082ae976fc936f553a",
    semanticView: "three_quarter_left",
    identityConformance: "CANONICAL_CONFORMANT_WITH_VIEW_DEPENDENT_DIFFERENCES",
    crop: Object.freeze({ left: 219, top: 215, width: 736, height: 786 }),
    scale: 0.6521739130434783,
    placement: Object.freeze({ x: 528, y: 255, width: 480, height: 513 }),
  }),
  Object.freeze({
    assetId: "canonical_three_quarter_right_v1",
    expectedPath: "assets/mascot/canonical/three_quarter_right.png",
    expectedSha256: "6fe3e1fcbc0cf076ea5627dcefac6f7d68f19d9e2d0a53d1df20e8eba2ac00ed",
    semanticView: "three_quarter_right",
    identityConformance: "CANONICAL_CONFORMANT_WITH_VIEW_DEPENDENT_DIFFERENCES",
    crop: Object.freeze({ left: 121, top: 241, width: 716, height: 664 }),
    scale: 0.6689944134078212,
    placement: Object.freeze({ x: 1024, y: 290, width: 479, height: 444 }),
  }),
]);

function sha256(buffer) {
  return crypto.createHash("sha256").update(buffer).digest("hex");
}

function assert(condition, message) {
  if (!condition) throw new Error(message);
}

function loadAndValidateSources() {
  const registry = createStudioAssetRegistry({ projectRoot: PROJECT_ROOT });
  return SOURCES.map((source) => {
    const asset = registry.getAssetById(source.assetId);
    assert(asset.path === source.expectedPath, `IDENTITY_SHEET_SOURCE_PATH_MISMATCH:${source.assetId}`);
    assert(asset.category === "canonical", `IDENTITY_SHEET_SOURCE_CATEGORY_INVALID:${source.assetId}`);
    assert(asset.characterId === "yimma", `IDENTITY_SHEET_SOURCE_CHARACTER_INVALID:${source.assetId}`);
    assert(asset.editoriallyApproved === true, `IDENTITY_SHEET_SOURCE_NOT_APPROVED:${source.assetId}`);
    assert(asset.technicallyUsable === true, `IDENTITY_SHEET_SOURCE_NOT_TECHNICALLY_USABLE:${source.assetId}`);
    assert(asset.productionEligible === true, `IDENTITY_SHEET_SOURCE_NOT_PRODUCTION_ELIGIBLE:${source.assetId}`);
    const absolutePath = path.resolve(PROJECT_ROOT, source.expectedPath);
    assert(fs.existsSync(absolutePath), `IDENTITY_SHEET_SOURCE_MISSING:${source.assetId}`);
    const sourceBuffer = fs.readFileSync(absolutePath);
    const actualSha256 = sha256(sourceBuffer);
    assert(actualSha256 === source.expectedSha256, `IDENTITY_SHEET_SOURCE_HASH_MISMATCH:${source.assetId}`);
    assert(asset.sha256 === source.expectedSha256, `IDENTITY_SHEET_REGISTRY_HASH_MISMATCH:${source.assetId}`);
    return { source, asset, absolutePath, sourceBuffer, actualSha256 };
  });
}

async function renderSource(entry) {
  const rendered = await sharp(entry.sourceBuffer)
    .extract(entry.source.crop)
    .resize({
      width: entry.source.placement.width,
      withoutEnlargement: true,
      kernel: sharp.kernel.lanczos3,
    })
    .png({ compressionLevel: 9, adaptiveFiltering: false, palette: false })
    .toBuffer({ resolveWithObject: true });
  assert(
    rendered.info.width === entry.source.placement.width &&
      rendered.info.height === entry.source.placement.height,
    `IDENTITY_SHEET_RENDER_DIMENSIONS_MISMATCH:${entry.source.assetId}`
  );
  const cropRatio = entry.source.crop.width / entry.source.crop.height;
  const placementRatio = rendered.info.width / rendered.info.height;
  assert(
    Math.abs(cropRatio - placementRatio) <= 0.003,
    `IDENTITY_SHEET_ASPECT_RATIO_DISTORTION:${entry.source.assetId}`
  );
  return {
    input: rendered.data,
    left: entry.source.placement.x,
    top: entry.source.placement.y,
  };
}

async function compose(validatedSources) {
  const layers = [];
  for (const source of validatedSources) layers.push(await renderSource(source));
  return sharp({
    create: {
      ...CANVAS,
      background: { r: 0, g: 0, b: 0, alpha: 0 },
    },
  })
    .composite(layers)
    .png({ compressionLevel: 9, adaptiveFiltering: false, palette: false })
    .toBuffer();
}

async function validateOutput(outputBuffer) {
  const image = sharp(outputBuffer);
  const metadata = await image.metadata();
  const stats = await image.stats();
  assert(metadata.format === "png", "IDENTITY_SHEET_OUTPUT_NOT_PNG");
  assert(metadata.width === CANVAS.width && metadata.height === CANVAS.height, "IDENTITY_SHEET_OUTPUT_SIZE_INVALID");
  assert(metadata.hasAlpha === true && metadata.channels === 4, "IDENTITY_SHEET_OUTPUT_ALPHA_REQUIRED");
  const alpha = stats.channels[3];
  assert(alpha.min === 0 && alpha.max === 255, "IDENTITY_SHEET_OUTPUT_TRANSPARENCY_INVALID");
  return {
    format: metadata.format,
    width: metadata.width,
    height: metadata.height,
    channels: metadata.channels,
    hasAlpha: metadata.hasAlpha,
    hasTransparentPixels: alpha.min < 255,
  };
}

function createManifest(validatedSources, outputSha256, outputValidation) {
  return {
    implementationVersion: IMPLEMENTATION_VERSION,
    artifactType: "CANONICAL_YIMMA_IDENTITY_SHEET_APPROVAL_CANDIDATE",
    outputPath: OUTPUT_RELATIVE_PATH,
    outputDimensions: { width: CANVAS.width, height: CANVAS.height },
    outputFormat: outputValidation.format,
    outputSha256,
    hasAlpha: outputValidation.hasAlpha,
    hasTransparentPixels: outputValidation.hasTransparentPixels,
    background: "transparent",
    productionApproved: false,
    reviewStatus: "pending_human_approval",
    studioRegistered: false,
    sources: validatedSources.map(({ source, asset, actualSha256 }) => ({
      studioAssetId: source.assetId,
      sourcePath: source.expectedPath,
      sourceSha256: actualSha256,
      sourceSemanticName: asset.semanticName,
      sourceView: source.semanticView,
      crop: { ...source.crop },
      scale: source.scale,
      placement: { ...source.placement },
      identityConformance: source.identityConformance,
    })),
  };
}

async function buildCandidate() {
  const validatedSources = loadAndValidateSources();
  const sourceHashesBefore = Object.fromEntries(
    validatedSources.map((entry) => [entry.source.assetId, entry.actualSha256])
  );
  const firstOutput = await compose(validatedSources);
  const secondOutput = await compose(validatedSources);
  const firstSha256 = sha256(firstOutput);
  const secondSha256 = sha256(secondOutput);
  assert(firstOutput.equals(secondOutput), "IDENTITY_SHEET_OUTPUT_BYTES_NOT_DETERMINISTIC");
  assert(firstSha256 === secondSha256, "IDENTITY_SHEET_OUTPUT_HASH_NOT_DETERMINISTIC");
  assert(firstSha256 === EXPECTED_OUTPUT_SHA256, `IDENTITY_SHEET_OUTPUT_HASH_UNEXPECTED:${firstSha256}`);
  const outputValidation = await validateOutput(firstOutput);
  const manifest = createManifest(validatedSources, firstSha256, outputValidation);
  const outputPath = path.resolve(PROJECT_ROOT, OUTPUT_RELATIVE_PATH);
  const manifestPath = path.resolve(PROJECT_ROOT, MANIFEST_RELATIVE_PATH);
  fs.mkdirSync(path.dirname(outputPath), { recursive: true });
  fs.mkdirSync(path.dirname(manifestPath), { recursive: true });
  fs.writeFileSync(outputPath, firstOutput);
  fs.writeFileSync(manifestPath, `${JSON.stringify(manifest, null, 2)}\n`, "utf8");
  for (const entry of validatedSources) {
    assert(
      sha256(fs.readFileSync(entry.absolutePath)) === sourceHashesBefore[entry.source.assetId],
      `IDENTITY_SHEET_SOURCE_MODIFIED:${entry.source.assetId}`
    );
  }
  assert(sha256(fs.readFileSync(outputPath)) === firstSha256, "IDENTITY_SHEET_WRITTEN_HASH_MISMATCH");
  assert(
    JSON.parse(fs.readFileSync(manifestPath, "utf8")).outputSha256 === firstSha256,
    "IDENTITY_SHEET_MANIFEST_HASH_MISMATCH"
  );
  return { outputPath, manifestPath, manifest, outputValidation };
}

if (require.main === module) {
  buildCandidate()
    .then((result) => {
      console.log(JSON.stringify({
        status: "IDENTITY_SHEET_READY_FOR_HUMAN_VISUAL_APPROVAL",
        outputPath: result.outputPath,
        manifestPath: result.manifestPath,
        outputSha256: result.manifest.outputSha256,
        outputValidation: result.outputValidation,
      }, null, 2));
    })
    .catch((error) => {
      console.error(error instanceof Error ? error.stack || error.message : error);
      process.exitCode = 1;
    });
}

module.exports = {
  IMPLEMENTATION_VERSION,
  OUTPUT_RELATIVE_PATH,
  MANIFEST_RELATIVE_PATH,
  EXPECTED_OUTPUT_SHA256,
  CANVAS,
  SOURCES,
  loadAndValidateSources,
  compose,
  validateOutput,
  createManifest,
  buildCandidate,
};
