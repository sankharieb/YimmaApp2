"use strict";

const fs = require("fs");
const path = require("path");

function assertAssetExists(assetPath, label) {
  if (!fs.existsSync(assetPath)) {
    throw new Error(`[lessonProduction] Missing ${label}: ${assetPath}`);
  }
}

function resolveSceneAssets(options = {}) {
  const projectRoot = path.resolve(options.projectRoot || process.cwd());
  const assets = {
    background: {
      assetId: "background_bathroom",
      absolutePath: path.join(
        projectRoot,
        "assets",
        "environments",
        "background",
        "background_bathroom.png"
      ),
    },
    mirror: {
      assetId: "mirror_object",
      absolutePath: path.join(
        projectRoot,
        "assets",
        "environments",
        "bathroom",
        "object_mirror.png"
      ),
    },
    sink: {
      assetId: "sink_object",
      absolutePath: path.join(
        projectRoot,
        "assets",
        "environments",
        "bathroom",
        "object_sink.png"
      ),
    },
    hairbrush: {
      assetId: "hairbrush_object",
      absolutePath: path.join(
        projectRoot,
        "assets",
        "environments",
        "hygiene",
        "object_hair_brush_v2.png"
      ),
    },
  };

  for (const [key, asset] of Object.entries(assets)) {
    assertAssetExists(asset.absolutePath, key);
  }

  return assets;
}

module.exports = {
  resolveSceneAssets,
};
