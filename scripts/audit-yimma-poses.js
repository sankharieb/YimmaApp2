"use strict";

const fs = require("fs");
const path = require("path");
const crypto = require("crypto");
const sharp = require("sharp");
const { createCharacterAssetRegistry } = require("../lib/character-library/characterAssetRegistry");

const REQUIRED_PILOT_POSES = Object.freeze([
  { id: "idle", relativePath: "assets/mascot/poses/mascot_idle.png" },
  { id: "point_right", relativePath: "assets/mascot/poses/mascot_point_right.png" },
  { id: "brush", relativePath: "assets/mascot/poses/mascot_brush.png" },
  { id: "celebrate", relativePath: "assets/mascot/poses/mascot_celebrate.png" },
  { id: "look_right", relativePath: "assets/mascot/poses/mascot_look_right.png" },
]);

function computeSha256(filePath) {
  return crypto.createHash("sha256").update(fs.readFileSync(filePath)).digest("hex");
}

async function inspectPoseFile(absolutePath) {
  if (!fs.existsSync(absolutePath)) {
    return {
      detectedFormat: null,
      width: null,
      height: null,
      hasAlpha: false,
      hasTransparentPixels: false,
      visibleForeground: false,
      sha256: null,
      errorCode: "POSE_ASSET_MISSING",
    };
  }

  let metadata;
  try {
    metadata = await sharp(absolutePath).metadata();
  } catch (error) {
    return {
      detectedFormat: null,
      width: null,
      height: null,
      hasAlpha: false,
      hasTransparentPixels: false,
      visibleForeground: false,
      sha256: computeSha256(absolutePath),
      errorCode: "POSE_ASSET_NOT_PNG",
      errorMessage: error instanceof Error ? error.message : String(error),
    };
  }

  let hasTransparentPixels = false;
  let visibleForeground = false;
  if (metadata.width && metadata.height) {
    const { data, info } = await sharp(absolutePath)
      .ensureAlpha()
      .raw()
      .toBuffer({ resolveWithObject: true });
    for (let index = 0; index < data.length; index += info.channels) {
      const alpha = data[index + 3];
      if (alpha === 0) {
        hasTransparentPixels = true;
      }
      if (alpha > 0) {
        visibleForeground = true;
      }
      if (hasTransparentPixels && visibleForeground) {
        break;
      }
    }
  }

  return {
    detectedFormat: metadata.format || null,
    width: metadata.width || null,
    height: metadata.height || null,
    hasAlpha: Boolean(metadata.hasAlpha),
    hasTransparentPixels,
    visibleForeground,
    sha256: computeSha256(absolutePath),
    errorCode:
      metadata.format !== "png"
        ? "POSE_ASSET_NOT_PNG"
        : !metadata.hasAlpha
          ? "POSE_ASSET_NO_ALPHA"
          : !hasTransparentPixels
            ? "POSE_ASSET_NO_TRANSPARENCY"
            : !visibleForeground
              ? "POSE_ASSET_EMPTY_FOREGROUND"
              : null,
  };
}

async function auditYimmaPoses(options = {}) {
  const projectRoot = path.resolve(options.projectRoot || process.cwd());
  const registry = createCharacterAssetRegistry({ projectRoot });
  const character = registry.getCharacter("yimma");
  const approvedPoseMap = new Map(
    (character.approvedPoses || []).map((entry) => [entry.relativePath.replace(/\\/g, "/"), entry.id])
  );

  const rows = [];
  for (const pose of REQUIRED_PILOT_POSES) {
    const absolutePath = path.resolve(projectRoot, pose.relativePath);
    const fileInspection = await inspectPoseFile(absolutePath);
    const approvedRegistryEntry = approvedPoseMap.get(pose.relativePath) || null;
    const validForProduction =
      approvedRegistryEntry === pose.id &&
      fileInspection.detectedFormat === "png" &&
      fileInspection.hasAlpha &&
      fileInspection.hasTransparentPixels &&
      fileInspection.visibleForeground;

    rows.push({
      poseId: pose.id,
      filename: path.basename(pose.relativePath),
      relativePath: pose.relativePath,
      detectedFormat: fileInspection.detectedFormat,
      width: fileInspection.width,
      height: fileInspection.height,
      hasAlpha: fileInspection.hasAlpha,
      hasTransparentPixels: fileInspection.hasTransparentPixels,
      visibleForeground: fileInspection.visibleForeground,
      sha256: fileInspection.sha256,
      approvedRegistryEntry,
      validForProduction,
      errorCode: validForProduction ? null : fileInspection.errorCode || "POSE_ASSET_NOT_APPROVED",
      validProductionReason: validForProduction
        ? "approved_pose_png_with_alpha_and_visible_transparency"
        : null,
    });
  }

  const invalidRows = rows.filter((row) => !row.validForProduction);
  return {
    projectRoot,
    characterId: character.id,
    requiredPoseCount: REQUIRED_PILOT_POSES.length,
    validPoseCount: rows.length - invalidRows.length,
    validForProduction: invalidRows.length === 0,
    rows,
    invalidRows,
  };
}

async function main() {
  const audit = await auditYimmaPoses();
  console.log(JSON.stringify(audit, null, 2));
  if (!audit.validForProduction) {
    console.error(
      "POSE_LIBRARY_NOT_PRODUCTION_READY: Approved transparent Yimma pose assets are required before six-scene production can run."
    );
    process.exitCode = 1;
  }
}

module.exports = {
  REQUIRED_PILOT_POSES,
  auditYimmaPoses,
};

if (require.main === module) {
  main().catch((error) => {
    console.error("Yimma pose audit FAIL");
    console.error(error instanceof Error ? error.stack || error.message : error);
    process.exit(1);
  });
}
