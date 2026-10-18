"use strict";

const { runMotionBrainTests } = require("../tests/motion-brain/motion-brain.test");

try {
  runMotionBrainTests();
  console.log("Yimma Native Motion Brain tests PASS");
} catch (error) {
  console.error("Yimma Native Motion Brain tests FAIL");
  console.error(error instanceof Error ? error.stack || error.message : error);
  process.exit(1);
}

module.exports = { runMotionBrainTests };
