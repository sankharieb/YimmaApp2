"use strict";

const fs = require("fs");
const path = require("path");
const { createStudioAssetRegistry } = require("./asset-registry");

function createStudioProductionValidator(options = {}) {
  const projectRoot = path.resolve(options.projectRoot || process.cwd());
  const assetRegistry = options.assetRegistry || createStudioAssetRegistry({ projectRoot });

  function validate(result) {
    const warnings = [];
    const blocked = [];

    for (const scene of result.resolvedLesson.scenes) {
      if (scene.durationMs <= 0) {
        blocked.push({ sceneId: scene.sceneId, reason: "INVALID_DURATION" });
      }
      for (const [slot, resolved] of Object.entries(scene.resolvedAssets)) {
        const originalRequest = scene.originalAssetRequests?.[slot] || null;
        if (originalRequest == null && resolved == null) {
          continue;
        }
        if (slot === "companion" && (resolved == null || resolved.resolved === false)) {
          continue;
        }
        if (!resolved || resolved.resolved !== true) {
          blocked.push({ sceneId: scene.sceneId, slot, reason: "UNRESOLVED_REQUIRED_ASSET" });
          continue;
        }
        if (!resolved.asset.editoriallyApproved) {
          blocked.push({ sceneId: scene.sceneId, slot, reason: "UNAPPROVED_ASSET" });
        }
        if (!resolved.asset.productionEligible) {
          blocked.push({ sceneId: scene.sceneId, slot, reason: "ASSET_NOT_PRODUCTION_ELIGIBLE" });
        }
        if (!assetRegistry._internal.isRelativePath(resolved.path)) {
          blocked.push({ sceneId: scene.sceneId, slot, reason: "ABSOLUTE_PATH_EXPOSED" });
        }
        const absolutePath = assetRegistry.getAbsoluteAssetPath(resolved.path);
        if (!fs.existsSync(absolutePath)) {
          blocked.push({ sceneId: scene.sceneId, slot, reason: "ASSET_FILE_MISSING" });
        }
      }
    }

    const timeline = result.renderManifest.scenes;
    for (let index = 0; index < timeline.length; index += 1) {
      const scene = timeline[index];
      if (!scene || typeof scene.startMs !== "number" || typeof scene.durationMs !== "number") {
        blocked.push({ sceneId: scene?.sceneId || `scene_${index + 1}`, reason: "INVALID_TIMELINE_ENTRY" });
        continue;
      }
      if (index > 0) {
        const previous = timeline[index - 1];
        if (scene.startMs < previous.startMs + previous.durationMs) {
          blocked.push({ sceneId: scene.sceneId, reason: "INVALID_TIMELINE_OVERLAP" });
        }
      }
      if (!scene.narrationPlan) {
        warnings.push({ sceneId: scene.sceneId, reason: "NARRATION_MISSING" });
      }
      if (!scene.captionPlan) {
        warnings.push({ sceneId: scene.sceneId, reason: "CAPTION_MISSING" });
      }
    }

    const status = blocked.length > 0 ? "blocked" : warnings.length > 0 ? "warning" : "ready";
    return {
      status,
      ready: status === "ready",
      warnings,
      blocked,
      unresolvedAssets: blocked.filter((entry) => entry.reason === "UNRESOLVED_REQUIRED_ASSET"),
    };
  }

  return {
    validate,
  };
}

module.exports = {
  createStudioProductionValidator,
};
