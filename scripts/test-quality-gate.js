"use strict";

const { runQualityGateTests } = require("../tests/quality-gate/quality-gate.test");

try {
  runQualityGateTests();
  console.log("Quality Gate tests PASS");
} catch (error) {
  console.error("Quality Gate tests FAIL");
  console.error(error instanceof Error ? error.stack || error.message : error);
  process.exit(1);
}
