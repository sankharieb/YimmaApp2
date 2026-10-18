"use strict";

const path = require("path");
const { createYimmaStudioService, createStudioAssetRegistry } = require("../lib/yimma-studio");

function main() {
  const projectRoot = path.resolve(__dirname, "..");
  const assetRegistry = createStudioAssetRegistry({ projectRoot });
  assetRegistry.validateRegistry();
  const studio = createYimmaStudioService({ projectRoot, assetRegistry });
  const result = studio.buildTrainingLesson({
    lessonId: "brush_hair_basic",
    intent: "teach_brush_hair",
    title: "Brush Your Hair",
    learnerProfile: {
      supportLevel: "moderate",
      languageLevel: "simple",
      sensoryPreference: "calm",
      repetitionLevel: "high",
    },
    outputIntent: "training_video",
  });
  console.log(
    JSON.stringify(
      {
        registrySummary: assetRegistry.summarize(),
        productionStatus: result.productionStatus,
        renderManifestVersion: result.renderManifest.renderManifestVersion,
      },
      null,
      2
    )
  );
  process.exitCode = result.productionStatus.status === "blocked" ? 1 : 0;
}

if (require.main === module) {
  try {
    main();
  } catch (error) {
    console.error("validate-yimma-studio FAIL");
    console.error(error instanceof Error ? error.stack || error.message : error);
    process.exit(1);
  }
}
