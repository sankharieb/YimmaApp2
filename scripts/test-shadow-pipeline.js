"use strict";

const { runShadowPipelineTests } = require("../tests/shadow-pipeline/shadow-pipeline.test");

try {
  const summary = runShadowPipelineTests();
  console.log(`YIMMA Shadow Lesson Pipeline tests PASS (${summary.assertionCount} assertions)`);
} catch (error) {
  console.error("YIMMA Shadow Lesson Pipeline tests FAIL");
  console.error(error instanceof Error ? error.stack || error.message : error);
  process.exit(1);
}

module.exports = { runShadowPipelineTests };
