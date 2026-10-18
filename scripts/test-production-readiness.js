"use strict";

const { runProductionReadinessTests } = require("../tests/production-readiness/production-readiness.test");

try {
  const summary = runProductionReadinessTests();
  console.log(`Production Lesson Readiness tests PASS (${summary.assertionCount} assertions)`);
} catch (error) {
  console.error("Production Lesson Readiness tests FAIL");
  console.error(error instanceof Error ? error.stack || error.message : error);
  process.exit(1);
}

module.exports = { runProductionReadinessTests };
