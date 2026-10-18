"use strict";
const { runNarrationReliabilityTests } = require("../tests/lesson-player/yimma-narration-reliability.test.js");
runNarrationReliabilityTests()
  .then(() => console.log("Yimma narration reliability R2 tests PASS"))
  .catch((error) => {
    console.error("Yimma narration reliability R2 tests FAIL");
    console.error(error instanceof Error ? error.stack || error.message : error);
    process.exit(1);
  });
