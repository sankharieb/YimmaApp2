"use strict";

const path = require("path");
const { createNativeProductionFrame } = require("../lib/native-production-frame-engine");

async function main() {
  const result = await createNativeProductionFrame({
    root: path.resolve(__dirname, ".."),
    requestPath: "data/native-production-frame-engine/brush_hair_scene_03.v1.json",
  });
  process.stdout.write(`${result.outputPath}\n`);
}

main().catch((error) => {
  console.error(error instanceof Error ? error.stack || error.message : error);
  process.exit(1);
});
