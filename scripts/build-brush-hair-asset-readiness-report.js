"use strict";

const fs = require("fs");
const path = require("path");
const {
  buildBrushHairAssetReadinessReport,
  buildBrushHairAssetRemediationQueue,
} = require("../lib/production-scene-renderer/brushHairAssetReadiness");

const PROJECT_ROOT = path.resolve(__dirname, "..");
const REGISTRY_PATH = path.join(PROJECT_ROOT, "assets", "yimma-studio", "asset-registry.json");
const OUTPUT_ROOT = path.join(PROJECT_ROOT, "data", "production-scene-renderer");
const REPORT_PATH = path.join(OUTPUT_ROOT, "brush_hair_asset_readiness_report.json");
const QUEUE_PATH = path.join(OUTPUT_ROOT, "brush_hair_asset_remediation_queue.json");

function toRelative(filePath) {
  return path.relative(PROJECT_ROOT, filePath).replace(/\\/g, "/");
}

function buildBrushHairAssetReadinessArtifacts() {
  const registry = JSON.parse(fs.readFileSync(REGISTRY_PATH, "utf8"));
  const report = buildBrushHairAssetReadinessReport(registry);
  const queue = buildBrushHairAssetRemediationQueue(report);
  fs.mkdirSync(OUTPUT_ROOT, { recursive: true });
  fs.writeFileSync(REPORT_PATH, `${JSON.stringify(report, null, 2)}\n`, "utf8");
  fs.writeFileSync(QUEUE_PATH, `${JSON.stringify(queue, null, 2)}\n`, "utf8");
  return {
    reportPath: toRelative(REPORT_PATH),
    queuePath: toRelative(QUEUE_PATH),
    sceneReadiness: report.sceneReadiness,
    remediationItemCount: queue.items.length,
  };
}

module.exports = { buildBrushHairAssetReadinessArtifacts };

if (require.main === module) {
  try {
    console.log(JSON.stringify(buildBrushHairAssetReadinessArtifacts(), null, 2));
  } catch (error) {
    console.error("build-brush-hair-asset-readiness-report FAIL");
    console.error(error instanceof Error ? error.stack || error.message : error);
    process.exit(1);
  }
}
