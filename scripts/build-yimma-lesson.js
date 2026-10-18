"use strict";

const path = require("path");
const fs = require("fs");
const { createYimmaStudioService, createStudioAssetRegistry } = require("../lib/yimma-studio");

function parseLessonArg(argv) {
  const lessonFlagIndex = argv.indexOf("--lesson");
  if (lessonFlagIndex >= 0 && argv[lessonFlagIndex + 1]) {
    return argv[lessonFlagIndex + 1];
  }
  return "brush_hair_basic";
}

function main() {
  const projectRoot = path.resolve(__dirname, "..");
  const lessonId = parseLessonArg(process.argv.slice(2));
  const outputDir = path.join(projectRoot, "data", "yimma-studio");
  fs.mkdirSync(outputDir, { recursive: true });

  const assetRegistry = createStudioAssetRegistry({ projectRoot });
  const studio = createYimmaStudioService({ projectRoot, assetRegistry });
  const result = studio.buildTrainingLesson({
    lessonId,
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

  const outputPath = path.join(outputDir, `${lessonId}.json`);
  fs.writeFileSync(outputPath, `${JSON.stringify(result, null, 2)}\n`);
  console.log(JSON.stringify({ outputPath: path.relative(projectRoot, outputPath).replace(/\\/g, "/"), productionStatus: result.productionStatus }, null, 2));
}

if (require.main === module) {
  try {
    main();
  } catch (error) {
    console.error("build-yimma-lesson FAIL");
    console.error(error instanceof Error ? error.stack || error.message : error);
    process.exit(1);
  }
}
