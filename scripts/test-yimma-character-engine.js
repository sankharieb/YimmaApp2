"use strict";

const { runYimmaCharacterEngineTests } = require("../tests/yimma-character-engine/character-engine.test");
const { runProductionMotionBlueprintTests } = require("../tests/production-motion/motion-blueprint.test");

try {
  runYimmaCharacterEngineTests();
  runProductionMotionBlueprintTests();
  console.log("Yimma Character Engine tests PASS");
} catch (error) {
  console.error("Yimma Character Engine tests FAIL");
  console.error(error instanceof Error ? error.stack || error.message : error);
  process.exit(1);
}

module.exports = { runYimmaCharacterEngineTests };
